import { inject } from "@adonisjs/core"
import type { HttpContext } from "@adonisjs/core/http"
import type {
  ProductTaxesSimulatorResult,
  ResolvedCandidate,
  ResolveProductTaxesResult,
} from "@taxdom/types"

import { db } from "#config/database"
import { RatesUnavailableError } from "#exceptions/ServiceErrors"
import { GetProductTaxesService } from "#services/GetProductTaxesService"
import { NomenclatureSearchService } from "#services/NomenclatureSearchService"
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

/**
 * Unified entry point for the product-tax simulator: accepts a free-text name, resolves it to
 * a catalogue product, and returns the taxes directly when the resolution is confident.
 * Otherwise the products to choose from are returned WITH their taxes, so the user can pick
 * client-side without a second request (and second captcha). When no product holds every
 * word of the query, the lines of the official nomenclature that do come first.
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
    const lines = await new NomenclatureSearchService(db).search(query, territory)

    return {
      query,
      // Empty when nothing was recognised
      candidates: [...lines, ...priced].slice(0, MAX_CANDIDATES),
    } satisfies ResolveProductTaxesResult
  }
}
