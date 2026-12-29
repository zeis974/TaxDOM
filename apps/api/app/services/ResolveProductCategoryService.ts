import logger from "@adonisjs/core/services/logger"

import { db } from "#config/database"
import { BadRequestError } from "#exceptions/ServiceErrors"
import { type ProductSearchHit, ProductService } from "#services/ProductService"

const SEARCH_LIMIT = 10
const MAX_CANDIDATES = 5

// A hit below the floor is noise. One is resolved without asking only when it covers the whole
// query and is clearly ahead: each product has its own HS code, so a wrong guess shows a wrong rate.
const HIT_SCORE_FLOOR = 0.35
const AUTO_RESOLVE_MARGIN = 0.15

export type MatchedProduct = {
  productName: string
  categoryID: string
  categoryName: string
  nomenclatureCode: string | null
}

export type CategoryMatch = {
  categoryID: string
  categoryName: string
  /** Code shared by every matched product of the category, to price it with. */
  nomenclatureCode: string | null
}

export type ResolveCategoryResult = {
  query: string
  /** Set when one product clearly answers the query. */
  product?: MatchedProduct
  /** Categories to choose from otherwise, best first. Empty when nothing matched. */
  candidates: CategoryMatch[]
}

/** The hit naming the query. Accents only count when two names differ by nothing else. */
function findExactHit(hits: ProductSearchHit[], query: string): ProductSearchHit | undefined {
  const typed = query.normalize("NFC").toLowerCase()
  const literal = hits.find((hit) => hit.productName.normalize("NFC").toLowerCase() === typed)
  if (literal) return literal

  const folded = hits.filter((hit) => hit.exact)
  return new Set(folded.map((hit) => hit.productName)).size === 1 ? folded[0] : undefined
}

/**
 * Turns a free-text product name into curated category candidates via a ranked
 * search over the product catalogue.
 */
export class ResolveProductCategoryService {
  async resolve(name: string): Promise<ResolveCategoryResult> {
    const query = name.trim()

    if (query.length < 2) {
      throw new BadRequestError("Requête trop courte")
    }

    const hits = (await new ProductService(db).searchByName(query, SEARCH_LIMIT)).filter(
      (hit) => hit.score >= HIT_SCORE_FLOOR,
    )

    const exactHit = findExactHit(hits, query)
    const best = exactHit ?? hits[0]
    // Product names are not unique: a namesake is only the same answer when it has the same rate
    const runnerUp = hits.find(
      (hit) =>
        hit.productName !== best?.productName ||
        hit.categoryID !== best.categoryID ||
        hit.nomenclatureCode !== best.nomenclatureCode,
    )
    const isConfident =
      best !== undefined &&
      (exactHit !== undefined ||
        (best.complete && best.score - (runnerUp?.score ?? 0) >= AUTO_RESOLVE_MARGIN))

    if (isConfident) {
      logger.info("[RESOLVE] query='%s' product='%s' score=%s", query, best.productName, best.score)
      return {
        query,
        product: {
          productName: best.productName,
          categoryID: best.categoryID,
          categoryName: best.categoryName,
          nomenclatureCode: best.nomenclatureCode,
        },
        candidates: [],
      }
    }

    // Hits come best first, so does the first hit of each category
    const byCategory = new Map<string, CategoryMatch>()
    for (const { categoryID, categoryName, nomenclatureCode } of hits) {
      const match = byCategory.get(categoryID)
      if (!match) {
        byCategory.set(categoryID, { categoryID, categoryName, nomenclatureCode })
      } else if (match.nomenclatureCode !== nomenclatureCode) {
        match.nomenclatureCode = null
      }
    }
    const candidates = [...byCategory.values()].slice(0, MAX_CANDIDATES)

    logger.info("[RESOLVE] query='%s' hits=%d categories=%d", query, hits.length, candidates.length)

    return { query, candidates }
  }
}
