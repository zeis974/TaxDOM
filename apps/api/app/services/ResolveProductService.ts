import logger from "@adonisjs/core/services/logger"

import { db } from "#config/database"
import { BadRequestError } from "#exceptions/ServiceErrors"
import { type ProductSearchHit, ProductService } from "#services/ProductService"

const SEARCH_LIMIT = 10
export const MAX_CANDIDATES = 5

// A hit below the floor is noise. One is resolved without asking only when it covers the whole
// query, the query covers one of its names and it is clearly ahead: each product has its own HS
// code, so a wrong guess shows a wrong rate.
const HIT_SCORE_FLOOR = 0.35
const AUTO_RESOLVE_MARGIN = 0.15
/** A product far behind the best one only shares a stray word with the query. */
const CANDIDATE_RATIO = 0.75

export type ResolveProductResult = {
  query: string
  /** Set when one product clearly answers the query. */
  product?: ProductSearchHit
  /** Products to choose from otherwise, best first. Empty when nothing matched. */
  candidates: ProductSearchHit[]
  /** False when no product offered holds every word of the query: they are only a guess. */
  isRecognised: boolean
}

/** Product names are not unique: namesakes are only one answer when they share their rates. */
function answerOf(hit: ProductSearchHit): string {
  return JSON.stringify([hit.productName, hit.categoryID, hit.nomenclatureCode])
}

/**
 * The hits naming the query, by their own name before an alias. Accents only count when two
 * names differ by nothing else.
 */
function findExactHits(hits: ProductSearchHit[], query: string): ProductSearchHit[] {
  const typed = query.normalize("NFC").toLowerCase()
  const literal = hits.filter((hit) => hit.productName.normalize("NFC").toLowerCase() === typed)
  if (literal.length > 0) return literal

  const named = hits.filter((hit) => hit.named)
  return named.length > 0 ? named : hits.filter((hit) => hit.exact)
}

/**
 * Turns a free-text product name into a catalogue product, or into the few products to choose
 * from, via a ranked search over the catalogue.
 */
export class ResolveProductService {
  async resolve(name: string): Promise<ResolveProductResult> {
    const query = name.trim()

    if (query.length < 2) {
      throw new BadRequestError("Requête trop courte")
    }

    const hits = (await new ProductService(db).searchByName(query, SEARCH_LIMIT)).filter(
      (hit) => hit.score >= HIT_SCORE_FLOOR,
    )

    const exactHits = findExactHits(hits, query)
    // Dropping a reference can leave the name of a product ignoring what another one does match
    const isPartial = !exactHits.some((hit) => hit.complete) && hits.some((hit) => hit.complete)
    const isExact = exactHits.length > 0 && !isPartial
    const matches = isExact ? exactHits : hits
    const [best] = matches
    const choices = [
      ...new Map(
        matches
          .filter((hit) => hit.score >= best.score * CANDIDATE_RATIO)
          .map((hit) => [answerOf(hit), hit]),
      ).values(),
    ]

    const runnerUp = best && hits.find((hit) => answerOf(hit) !== answerOf(best))
    const isConfident =
      best !== undefined &&
      (isExact
        ? choices.length === 1
        : best.complete && best.whole && best.score - (runnerUp?.score ?? 0) >= AUTO_RESOLVE_MARGIN)

    if (isConfident) {
      logger.info("[RESOLVE] query='%s' product='%s' score=%s", query, best.productName, best.score)
      return { query, product: best, candidates: [], isRecognised: true }
    }

    const candidates = choices.slice(0, MAX_CANDIDATES)
    logger.info("[RESOLVE] query='%s' hits=%d candidates=%d", query, hits.length, candidates.length)

    return { query, candidates, isRecognised: choices.some((hit) => hit.exact || hit.complete) }
  }
}
