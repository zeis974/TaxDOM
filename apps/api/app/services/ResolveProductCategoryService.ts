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

    // Rank categories by how often they appear in the search hits,
    // keeping the best (lowest) hit position as the tie-breaker.
    const byCategory = new Map<
      string,
      { categoryID: string; categoryName: string; count: number; bestRank: number }
    >()
    hits.forEach((hit, rank) => {
      const existing = byCategory.get(hit.categoryID)
      if (existing) {
        existing.count += 1
      } else {
        byCategory.set(hit.categoryID, {
          categoryID: hit.categoryID,
          categoryName: hit.categoryName,
          count: 1,
          bestRank: rank,
        })
      }
    })

    const candidates: CategoryMatch[] = [...byCategory.values()]
      .sort((a, b) => b.count - a.count || a.bestRank - b.bestRank)
      .slice(0, MAX_CANDIDATES)
      .map(({ categoryID, categoryName }) => ({ categoryID, categoryName }))

    logger.info("[RESOLVE] query='%s' hits=%d categories=%d", query, hits.length, candidates.length)

    return { query, candidates }
  }
}
