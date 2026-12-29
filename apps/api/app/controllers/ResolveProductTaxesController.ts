import { inject } from "@adonisjs/core"
import type { HttpContext } from "@adonisjs/core/http"
import type {
  ProductTaxesSimulatorResult,
  ResolvedCategoryCandidate,
  ResolveProductTaxesResult,
} from "@taxdom/types"

import { db } from "#config/database"
import { RatesUnavailableError } from "#exceptions/ServiceErrors"
import { GetProductTaxesService } from "#services/GetProductTaxesService"
// Value import (not `import type`): @inject() needs the runtime class for DI metadata.
import { ResolveProductCategoryService } from "#services/ResolveProductCategoryService"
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
 * Unified entry point for the product-tax simulator: accepts a free-text name,
 * resolves it to a curated category (catalogue name search),
 * and returns the taxes directly when the resolution is confident. Otherwise
 * each candidate category is returned WITH its taxes precomputed, so
 * the user can pick client-side without a second request (and second captcha).
 */
@inject()
export default class ResolveProductTaxesController {
  constructor(private resolver: ResolveProductCategoryService) {}

  async handle({ request }: HttpContext) {
    const payload = await request.validateUsing(ResolveProductTaxesValidator)

    const taxesService = new GetProductTaxesService(db)
    const resolution = await this.resolver.resolve(payload.name)

    if (resolution.product) {
      const { product } = resolution
      const taxes = await availableTaxes(
        taxesService.getTaxesForProduct({
          product: product.productName,
          origin: payload.origin,
          territory: payload.territory,
        }),
      )

      return {
        query: resolution.query,
        resolvedLabel: product.productName.toUpperCase(),
        taxes,
        candidates: [],
      } satisfies ResolveProductTaxesResult
    }

    // No confident match → precompute the taxes of each category so the user can pick
    // client-side. Empty array means nothing was recognised.
    const candidates: ResolvedCategoryCandidate[] = await Promise.all(
      resolution.candidates.map(async (candidate) => {
        const taxes = await availableTaxes(
          taxesService.getTaxesForCategory({
            categoryID: candidate.categoryID,
            nomenclatureCode: candidate.nomenclatureCode,
            label: candidate.categoryName,
            origin: payload.origin,
            territory: payload.territory,
          }),
        )
        return {
          categoryID: candidate.categoryID,
          categoryName: candidate.categoryName,
          taxes,
        }
      }),
    )

    return {
      query: resolution.query,
      candidates,
    } satisfies ResolveProductTaxesResult
  }
}
