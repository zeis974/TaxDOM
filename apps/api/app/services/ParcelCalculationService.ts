import type { ParcelSimulatorResult } from "@taxdom/types"
import { and, eq, inArray, sql } from "drizzle-orm"
import type { NodePgDatabase } from "drizzle-orm/node-postgres"

import type * as schema from "#database/schema"
import { categories, origins, products as productsTable, taxes } from "#database/schema"
import { NotFoundError, RatesUnavailableError } from "#exceptions/ServiceErrors"
import { normalizeCountryName } from "#lib/normalize_name"
import { type ResolvedTaxes, RitaTaxResolverService } from "#services/RitaTaxResolverService"
import { pricingCode } from "#services/RitaTaxRules"

type DB = NodePgDatabase<typeof schema>

// As of April 1, 2023, the "franchise threshold" was raised to 400 euros
const FRANCHISE_THRESHOLD_BETWEEN_INDIVIDUALS = 400
const FRANCHISE_THRESHOLD_CUSTOMER = 22
// Parcels sent from outside the EU keep the 45 euro gift franchise.
// https://www.douane.gouv.fr/fiche/recevoir-un-colis-envoye-par-un-particulier
const FRANCHISE_THRESHOLD_FROM_THIRD_COUNTRY = 45

// COLISSIMO
const COLISSIMO_CARRIER_FEE = 5

// CHRONOPOST
const CHRONOPOST_CARRIER_FEE_INF_1000 = 21
const CHRONOPOST_CARRIER_FEE_SUP_1000 = 29
const CHRONOPOST_CARRIER_FEE = 10

export type ParcelProductInput = {
  name: string
  price: number
}

export type ParcelCalculationInput = {
  customer: string
  deliveryPrice: number
  origin: string
  products: ParcelProductInput[]
  territory: string
  transporter: string
}

export class ParcelCalculationService {
  constructor(private db: DB) {}

  private async isEUOrigin(originName: string): Promise<boolean> {
    // Origin names may be stored with or without accents: "GRÈCE" and "GRECE".
    const normalized = normalizeCountryName(originName)
    const euOrigins = await this.db
      .select({ originName: origins.originName })
      .from(origins)
      .where(eq(origins.isEU, true))
    return euOrigins.some((origin) => normalizeCountryName(origin.originName) === normalized)
  }

  private getTaxApplicability({
    dutyPrice,
    isBetweenIndividuals,
    isEU,
    transporter,
  }: {
    dutyPrice: number
    isBetweenIndividuals: boolean
    isEU: boolean
    transporter: string
  }): "yes" | "no" | "maybe" {
    const franchiseThreshold = isEU
      ? FRANCHISE_THRESHOLD_BETWEEN_INDIVIDUALS
      : FRANCHISE_THRESHOLD_FROM_THIRD_COUNTRY

    const privateThresholdExceeded = dutyPrice > franchiseThreshold
    const customerThresholdExceeded = dutyPrice > FRANCHISE_THRESHOLD_CUSTOMER

    const isPrivateApplicable = privateThresholdExceeded && isBetweenIndividuals
    const isCustomerApplicable = customerThresholdExceeded && !isBetweenIndividuals

    if (isCustomerApplicable && transporter === "CHRONOPOST") return "maybe"
    return isPrivateApplicable || isCustomerApplicable ? "yes" : "no"
  }

  private getChronopostFee(dutyPrice: number, isBetweenIndividuals: boolean): number {
    if (dutyPrice < 100 && !isBetweenIndividuals) {
      return CHRONOPOST_CARRIER_FEE
    }
    return dutyPrice < 1000 ? CHRONOPOST_CARRIER_FEE_INF_1000 : CHRONOPOST_CARRIER_FEE_SUP_1000
  }

  async calculate(input: ParcelCalculationInput): Promise<ParcelSimulatorResult> {
    const { customer, deliveryPrice, origin, products, territory, transporter } = input

    const totalProductPrice = products.reduce((acc, product) => acc + product.price, 0)
    const dutyPrice = totalProductPrice + deliveryPrice
    const isBetweenIndividuals = customer === "Oui"
    const isEU = await this.isEUOrigin(origin)

    const taxApplicability = this.getTaxApplicability({
      dutyPrice,
      isBetweenIndividuals,
      isEU,
      transporter,
    })

    const productNames = [...new Set(products.map((product) => product.name.toUpperCase()))]
    const productResults = await this.db
      .select({
        productName: sql<string>`upper(${productsTable.productName})`,
        productCode: productsTable.nomenclatureCode,
        categoryCode: categories.nomenclatureCode,
        tva: taxes.tva,
        om: taxes.om,
        omr: taxes.omr,
      })
      .from(productsTable)
      .innerJoin(categories, eq(productsTable.categoryID, categories.categoryID))
      .innerJoin(taxes, eq(categories.taxID, taxes.taxID))
      .where(
        and(
          inArray(sql`upper(${productsTable.productName})`, productNames),
          eq(productsTable.available, true),
        ),
      )
      // Names are not unique: pick the same row as the product simulator.
      .orderBy(
        sql`upper(${productsTable.productName})`,
        categories.categoryName,
        productsTable.productID,
      )

    const resolvedNames = new Set(productResults.map((result) => result.productName))
    const missingNames = productNames.filter((name) => !resolvedNames.has(name))

    if (missingNames.length > 0) {
      throw new NotFoundError(`Produit(s) introuvable(s) : ${missingNames.join(", ")}`)
    }

    const resolver = new RitaTaxResolverService(this.db)
    // Product names are not unique: the first row of each one wins.
    const firstResults = new Map<string, (typeof productResults)[number]>()
    for (const result of productResults) {
      if (!firstResults.has(result.productName)) firstResults.set(result.productName, result)
    }
    const resolvedByCode = new Map<string, Promise<ResolvedTaxes | null>>()
    // Coded products RITA has no rate for: the category's rates would be a guess
    const unpriced: string[] = []
    const ratesByName = new Map<string, ResolvedTaxes>(
      await Promise.all(
        [...firstResults.values()].map(async (result): Promise<[string, ResolvedTaxes]> => {
          const code = pricingCode(result.productCode, result.categoryCode)
          let pending: Promise<ResolvedTaxes | null> | undefined
          if (code) {
            pending = resolvedByCode.get(code)
            if (!pending) {
              pending = resolver.resolve(code, territory)
              resolvedByCode.set(code, pending)
            }
          }
          const resolved = pending ? await pending : null
          if (code && !resolved) unpriced.push(result.productName)
          return [
            result.productName,
            resolved ?? { tva: Number(result.tva), om: Number(result.om), omr: Number(result.omr) },
          ]
        }),
      ),
    )

    if (unpriced.length > 0) {
      throw new RatesUnavailableError(
        `Taux non disponibles pour ce DOM : ${unpriced.sort().join(", ")}`,
      )
    }

    // Each product is taxed at its own rates; delivery is spread pro rata to value,
    // since it is part of the customs value of every item in the parcel.
    const amounts = { om: 0, omr: 0, tva: 0 }
    for (const product of products) {
      const rates = ratesByName.get(product.name.toUpperCase()) as ResolvedTaxes
      const share = totalProductPrice > 0 ? product.price / totalProductPrice : 0
      const base = product.price + deliveryPrice * share
      amounts.om += (base * rates.om) / 100
      amounts.omr += (base * rates.omr) / 100
      amounts.tva += (base * rates.tva) / 100
    }

    const omPrice = Math.round(amounts.om)
    const omrPrice = Math.round(amounts.omr)
    const tvaPrice = Math.round(amounts.tva)

    // Effective rates over the whole parcel, equal to the product rates when they all match.
    const effectiveRate = (amount: number) =>
      dutyPrice > 0 ? Math.round((amount / dutyPrice) * 10000) / 100 : 0
    const om = effectiveRate(amounts.om)
    const omr = effectiveRate(amounts.omr)
    const tva = effectiveRate(amounts.tva)

    let carrierFee = 0

    if (transporter === "CHRONOPOST" && isEU) {
      carrierFee = this.getChronopostFee(dutyPrice, isBetweenIndividuals)
    } else if (transporter === "COLISSIMO" && isEU) {
      carrierFee = COLISSIMO_CARRIER_FEE
    }

    const totalTaxes = omrPrice + omPrice + tvaPrice + carrierFee

    return {
      carrierFee,
      dutyPrice,
      products,
      totalTaxes,
      amounts: { om: omPrice, omr: omrPrice, tva: tvaPrice },
      taxes: {
        applicable: taxApplicability,
        om,
        omr,
        tva,
      },
      taxesInfo: {
        applicable: taxApplicability,
        privateCustomer: isBetweenIndividuals,
      },
    }
  }
}
