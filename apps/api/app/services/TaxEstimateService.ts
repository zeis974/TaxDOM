import type { EstimatedItem, TaxEstimate, TaxSettings } from "@taxdom/types"
import { and, eq, inArray, sql } from "drizzle-orm"
import type { NodePgDatabase } from "drizzle-orm/node-postgres"

import type * as schema from "#database/schema"
import { categories, products, taxes } from "#database/schema"
import { NotFoundError } from "#exceptions/ServiceErrors"
import { GetProductTaxesService } from "#services/GetProductTaxesService"
import { NomenclatureSearchService } from "#services/NomenclatureSearchService"
import { exemptionThreshold } from "#services/ParcelTaxRules"
import { type DetailedTaxes, RitaTaxResolverService } from "#services/RitaTaxResolverService"
import { pricingCode } from "#services/RitaTaxRules"
import { TaxSettingsService } from "#services/TaxSettingsService"
import { TransporterRulesService } from "#services/TransporterRulesService"

type DB = NodePgDatabase<typeof schema>

/** A catalogue product by its name, or a line of the official nomenclature by its code. */
export type EstimateItemInput = {
  name?: string
  nomenclatureCode?: string
  price: number
}

export type TaxEstimateInput = {
  items: EstimateItemInput[]
  deliveryPrice: number
  origin: string
  territory: string
  isGift: boolean
  /** Name of a transporter. */
  carrier?: string
}

const toCents = (euros: number) => Math.round(euros * 100)

/** Delivery is part of the customs value of every item, pro rata to its price. */
function itemBase(item: EstimatedItem, goodsValue: number, deliveryPrice: number): number {
  return item.price + (deliveryPrice * item.price) / goodsValue
}

function ratedItem(
  item: { label: string; price: number; nomenclatureCode: string; dutyRate?: number },
  detailed: DetailedTaxes | null | undefined,
): EstimatedItem {
  if (!detailed) return { ...item, rateSource: "unavailable" }
  const { legalBasis, collectedOn, ...rates } = detailed
  return { ...item, rateSource: "rita", rates, legalBasis, collectedOn }
}

export class TaxEstimateService {
  constructor(private db: DB) {}

  async estimate(input: TaxEstimateInput): Promise<TaxEstimate> {
    const { deliveryPrice, isGift, carrier } = input
    const territory = input.territory.toUpperCase()

    const { isEU } = await new GetProductTaxesService(this.db).assertAvailable(
      input.origin.toUpperCase(),
      territory,
    )
    const items = await this.resolveItems(input.items, territory)
    const settings = await new TaxSettingsService(this.db).load([
      "purchaseExemption",
      "euGiftExemption",
      "nonEuGiftExemption",
      "lowValueLimit",
      "lowValueDuty",
    ])

    // Thresholds are compared in cents, where sums of prices stay exact
    const goodsCents = items.reduce((sum, item) => sum + toCents(item.price), 0)
    const goodsValue = goodsCents / 100
    const customsValue = (goodsCents + toCents(deliveryPrice)) / 100
    const threshold = exemptionThreshold({ isGift, isEU }, settings)
    const isExempt = goodsCents <= toCents(threshold)

    // The exemption of a non-EU gift covers customs duties, the one of a purchase does not
    let customsDuties: TaxEstimate["customsDuties"] = { status: "not_included", flatAmount: null }
    if (isEU || (isGift && isExempt)) customsDuties = { status: "none" }
    else if (!isGift) customsDuties = this.computeDuties(items, goodsCents, deliveryPrice, settings)
    const hasDuties = customsDuties.status === "included"

    const estimatedTaxes = isExempt
      ? { tva: 0, om: 0, omr: 0 }
      : this.computeTaxes(items, goodsValue, deliveryPrice, hasDuties)

    let fee: TaxEstimate["carrierFee"] = { status: "unknown" }
    if (isExempt && customsDuties.status === "none") fee = { status: "none" }
    else if (carrier && !isExempt) {
      const resolved = await new TransporterRulesService(this.db).resolveFee(carrier, {
        amount: customsValue,
        // Assumed: the simulator does not ask who receives the parcel
        isIndividual: true,
        originIsEU: isEU,
        territory,
      })
      if (resolved) fee = { status: "included", ...resolved }
    }

    return {
      goodsValue,
      customsValue,
      exemption: { threshold, applies: isExempt },
      taxes: estimatedTaxes,
      customsDuties,
      carrierFee: fee,
      amountDue:
        estimatedTaxes &&
        estimatedTaxes.tva +
          estimatedTaxes.om +
          estimatedTaxes.omr +
          (customsDuties.status === "included" ? customsDuties.amount : 0) +
          (fee.status === "included" ? fee.amount : 0),
      items,
    }
  }

  /** Duties of a non-EU purchase, counted only when every item has a plain rate. */
  private computeDuties(
    items: EstimatedItem[],
    goodsCents: number,
    deliveryPrice: number,
    { lowValueLimit, lowValueDuty }: TaxSettings,
  ): TaxEstimate["customsDuties"] {
    if (goodsCents <= toCents(lowValueLimit)) {
      const categoryCount = new Set(items.map((item) => item.nomenclatureCode ?? item.label)).size
      return { status: "not_included", flatAmount: lowValueDuty * categoryCount }
    }

    let amount = 0
    for (const item of items) {
      if (item.dutyRate === undefined) return { status: "not_included", flatAmount: null }
      amount += (itemBase(item, goodsCents / 100, deliveryPrice) * item.dutyRate) / 100
    }
    return { status: "included", amount: Math.round(amount) }
  }

  /**
   * Each item is taxed at its own rates. Customs duties are part of the VAT base, not of the
   * octroi de mer one. Rounded to the euro per tax.
   */
  private computeTaxes(
    items: EstimatedItem[],
    goodsValue: number,
    deliveryPrice: number,
    hasDuties: boolean,
  ): TaxEstimate["taxes"] {
    const amounts = { tva: 0, om: 0, omr: 0 }
    for (const item of items) {
      if (item.rateSource === "unavailable") return null
      const base = itemBase(item, goodsValue, deliveryPrice)
      const duty = hasDuties ? (base * (item.dutyRate ?? 0)) / 100 : 0
      amounts.tva += ((base + duty) * item.rates.tva) / 100
      amounts.om += (base * item.rates.om) / 100
      amounts.omr += (base * item.rates.omr) / 100
    }
    return {
      tva: Math.round(amounts.tva),
      om: Math.round(amounts.om),
      omr: Math.round(amounts.omr),
    }
  }

  private async resolveItems(
    inputs: EstimateItemInput[],
    territory: string,
  ): Promise<EstimatedItem[]> {
    const names = inputs.flatMap(({ name }) => (name ? [name.toUpperCase()] : []))
    const rows = names.length > 0 ? await this.findProducts(names) : []
    // Product names are not unique: the first row of each one wins
    const productsByName = new Map(rows.toReversed().map((row) => [row.key, row]))

    const missing = names.filter((name) => !productsByName.has(name))
    if (missing.length > 0) {
      throw new NotFoundError(`Produit(s) introuvable(s) : ${missing.join(", ")}`)
    }

    const codes = rows.flatMap((row) => pricingCode(row.productCode, row.categoryCode) ?? [])
    const resolver = new RitaTaxResolverService(this.db)
    const detailed = await resolver.resolveDetailed(codes, territory)
    const duties = await resolver.resolveDuties(codes)

    return Promise.all(
      inputs.map(async ({ name, nomenclatureCode, price }): Promise<EstimatedItem> => {
        const product = name && productsByName.get(name.toUpperCase())
        if (product) {
          const { label } = product
          const code = pricingCode(product.productCode, product.categoryCode)
          if (code) {
            const dutyRate = duties.get(code)
            return ratedItem({ label, price, nomenclatureCode: code, dutyRate }, detailed.get(code))
          }
          return {
            label,
            price,
            nomenclatureCode: null,
            rateSource: "default",
            rates: {
              tva: Number(product.tva),
              om: Number(product.om),
              omr: Number(product.omr),
            },
          }
        }

        const code = nomenclatureCode ?? ""
        const line = await new NomenclatureSearchService(this.db).describe(code, territory)
        if (!line) throw new NotFoundError(`Code douanier introuvable : ${code}`)
        // No duty: only the catalogue has its anti-dumping duties collected, and a line could
        // inherit the normal duty of its chapter while missing its own
        return ratedItem({ label: line.label, price, nomenclatureCode: code }, line.taxes)
      }),
    )
  }

  private findProducts(names: string[]) {
    const key = sql<string>`upper(${products.productName})`
    return (
      this.db
        .select({
          key,
          label: products.productName,
          productCode: products.nomenclatureCode,
          categoryCode: categories.nomenclatureCode,
          tva: taxes.tva,
          om: taxes.om,
          omr: taxes.omr,
        })
        .from(products)
        .innerJoin(categories, eq(products.categoryID, categories.categoryID))
        .innerJoin(taxes, eq(categories.taxID, taxes.taxID))
        .where(and(inArray(key, names), eq(products.available, true)))
        // Names are not unique: pick the same row as the other simulators
        .orderBy(key, categories.categoryName, products.productID)
    )
  }
}
