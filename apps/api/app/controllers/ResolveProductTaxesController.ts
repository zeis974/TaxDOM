import { inject } from "@adonisjs/core"
import type { HttpContext } from "@adonisjs/core/http"
import logger from "@adonisjs/core/services/logger"
import type {
  ProductTaxesSimulatorResult,
  ResolvedCandidate,
  ResolveProductTaxesResult,
} from "@taxdom/types"

import { db } from "#config/database"
import { RatesUnavailableError } from "#exceptions/ServiceErrors"
import { GetProductTaxesService } from "#services/GetProductTaxesService"
import { codePrefix, NomenclatureSearchService } from "#services/NomenclatureSearchService"
import { ProductIndexService } from "#services/ProductIndexService"
import { ProductSearchService } from "#services/ProductSearchService"
import type { ProductSearchHit } from "#services/ProductService"
// Value import (not `import type`): @inject() needs the runtime class for DI metadata.
import { MAX_CANDIDATES, ResolveProductService } from "#services/ResolveProductService"
import { ResolveProductTaxesValidator } from "#validators/ResolveProductTaxesValidator"

/** Undefined when the rates are not available, so one product cannot fail the whole answer. */
async function availableTaxes(result: Promise<ProductTaxesSimulatorResult>) {
  try {
    return (await result).taxes
  } catch (error) {
    if (error instanceof RatesUnavailableError) return undefined
    throw error
  }
}

/** One line inside the other would offer the same product twice. */
function isSameLine(a: ResolvedCandidate, b: ResolvedCandidate): boolean {
  if (a.source !== "nomenclature" || b.source !== "nomenclature") return false
  const [first, second] = [a, b].map((line) => codePrefix(line.nomenclatureCode))
  return first.startsWith(second) || second.startsWith(first)
}

/**
 * Unified entry point for the product-tax simulator: accepts a free-text name, resolves it to
 * a catalogue product, and returns the taxes directly when the resolution is confident.
 * Otherwise the products to choose from are returned WITH their taxes, so the user can pick
 * client-side without a second request (and second captcha). When no product holds every
 * word of the query, the product index comes first, then the lines of the official
 * nomenclature, and the search is recorded for the index to learn from.
 */
@inject()
export default class ResolveProductTaxesController {
  constructor(private resolver: ResolveProductService) {}

  async handle({ request }: HttpContext) {
    const { name, origin, territory } = await request.validateUsing(ResolveProductTaxesValidator)

    const taxesService = new GetProductTaxesService(db)
    const { query, product, candidates, isRecognised } = await this.resolver.resolve(name)

    // Priced from the row found by the search, so namesakes keep their own rates
    const price = (hit: ProductSearchHit) =>
      availableTaxes(
        taxesService.getTaxesForCategory({
          categoryID: hit.categoryID,
          nomenclatureCode: hit.nomenclatureCode,
          label: hit.productName,
          origin,
          territory,
        }),
      )

    if (product) {
      return {
        query,
        resolvedLabel: product.productName,
        taxes: await price(product),
        candidates: [],
      } satisfies ResolveProductTaxesResult
    }

    const priced: ResolvedCandidate[] = await Promise.all(
      candidates.map(async (candidate) => ({
        source: "catalogue" as const,
        productID: candidate.productID,
        label: candidate.productName,
        categoryName: candidate.categoryName,
        taxes: await price(candidate),
      })),
    )

    if (isRecognised) return { query, candidates: priced } satisfies ResolveProductTaxesResult

    await taxesService.assertAvailable(origin.toUpperCase(), territory.toUpperCase())
    const nomenclature = new NomenclatureSearchService(db)
    const found = await new ProductIndexService(db).classify(query)
    const indexed = await nomenclature.offer(found, territory)

    // A settled answer of the index stands alone
    let offered = indexed
    if (indexed.length === 0 || !found[0].isSettled) {
      const lines = await nomenclature.search(query, territory)
      const others = lines.filter((line) => !indexed.some((known) => isSameLine(known, line)))
      offered = [...indexed, ...others, ...priced].slice(0, MAX_CANDIDATES)
    }

    const searchID = await new ProductSearchService(db).record(query, offered).catch((error) => {
      logger.warn({ err: error }, "[RESOLVE] search not recorded")
      return undefined
    })

    // Empty when nothing was recognised
    return { query, searchID, candidates: offered } satisfies ResolveProductTaxesResult
  }
}
