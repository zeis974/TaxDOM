import type { ProductSearch, ResolvedCandidate } from "@taxdom/types"
import { and, desc, eq, gt, inArray, lt, ne, sql } from "drizzle-orm"
import type { NodePgDatabase } from "drizzle-orm/node-postgres"

import type * as schema from "#database/schema"
import { customsNomenclatures, productSearchChoices, productSearches } from "#database/schema"
import { BadRequestError, NotFoundError } from "#exceptions/ServiceErrors"
import { searchKey } from "#lib/product_classifier"
import { codePrefix } from "#services/NomenclatureSearchService"
import { ProductIndexService } from "#services/ProductIndexService"

type DB = NodePgDatabase<typeof schema>

export type SearchDecision = {
  status: ProductSearch["status"]
  codes?: string[]
}

/** An email address, or a phone, parcel or order number: not the name of a product. */
// "×" and "*" separate dimensions, not the digits of a number
const PERSONAL_DATA = /@|(\d[^\p{L}\d×*]{0,3}){8}/u
/** A search made once may hold anything: it is not kept longer than this. */
const RETENTION_DAYS = 90
const PAGE_SIZE = 200

/**
 * The searches the catalogue did not recognise. Visitors say what they look for and which choice
 * suits them, an administrator confirms the code, and the product index learns the name.
 */
export class ProductSearchService {
  constructor(private db: DB) {}

  /** Counts a search and the choices offered for it. Returns nothing when it must not be kept. */
  async record(text: string, candidates: ResolvedCandidate[]): Promise<string | undefined> {
    const key = searchKey(text)
    if (!key || PERSONAL_DATA.test(text)) return undefined

    const [{ searchID }] = await this.db
      .insert(productSearches)
      .values({ searchKey: key, text })
      .onConflictDoUpdate({
        target: productSearches.searchKey,
        set: {
          searchCount: sql`${productSearches.searchCount} + 1`,
          lastSeenAt: sql`now()`,
        },
      })
      .returning({ searchID: productSearches.searchID })

    // The choices depend on the DOM: the new ones join those already offered
    if (candidates.length > 0) {
      await this.db
        .insert(productSearchChoices)
        .values(
          candidates.map((candidate) =>
            candidate.source === "nomenclature"
              ? {
                  searchID,
                  choice: candidate.nomenclatureCode,
                  label: [candidate.label, candidate.heading].filter(Boolean).join(" · "),
                }
              : { searchID, choice: candidate.label, label: candidate.label },
          ),
        )
        .onConflictDoNothing()
    }

    await this.forgetOldSearches()
    return searchID
  }

  /** Counts the choice of a visitor, among those offered for the search. */
  async choose(searchID: string, choice: string): Promise<void> {
    const updated = await this.db
      .update(productSearchChoices)
      .set({ clicks: sql`${productSearchChoices.clicks} + 1` })
      .where(
        and(eq(productSearchChoices.searchID, searchID), eq(productSearchChoices.choice, choice)),
      )
      .returning({ choice: productSearchChoices.choice })
    if (updated.length === 0) throw new NotFoundError("Choix introuvable")
  }

  /** Searches waiting for a decision, or those already decided, the most useful first. */
  async findAll({
    isDecided,
    page = 1,
  }: {
    isDecided: boolean
    page?: number
  }): Promise<ProductSearch[]> {
    const { status, searchCount, lastSeenAt, searchID } = productSearches
    const rows = await this.db
      .select()
      .from(productSearches)
      .where(isDecided ? ne(status, "pending") : eq(status, "pending"))
      // The ID settles ties, so that no search is listed on two pages
      .orderBy(desc(searchCount), desc(lastSeenAt), desc(searchID))
      .limit(PAGE_SIZE)
      .offset((page - 1) * PAGE_SIZE)
    if (rows.length === 0) return []

    const clicked = await this.db
      .select()
      .from(productSearchChoices)
      .where(
        and(
          inArray(
            productSearchChoices.searchID,
            rows.map((row) => row.searchID),
          ),
          gt(productSearchChoices.clicks, 0),
        ),
      )
      .orderBy(desc(productSearchChoices.clicks))
    const clicksOf = Map.groupBy(clicked, (choice) => choice.searchID)

    // Not the codes clicked: each only stands for the lines sharing its rate
    const classifier = await new ProductIndexService(this.db).getClassifier()
    const prefixesOf = new Map(
      rows.map(({ searchID, text, codes }) => [
        searchID,
        [...new Set([...codes, ...classifier.classify(text).map(({ prefix }) => prefix)])],
      ]),
    )
    const descriptions = await this.findDescriptions([...prefixesOf.values()].flat())

    return rows.map((row) => ({
      searchID: row.searchID,
      text: row.text,
      searchCount: row.searchCount,
      status: row.status,
      codes: row.codes,
      lastSeenAt: row.lastSeenAt.toISOString(),
      clicks: (clicksOf.get(row.searchID) ?? []).map(({ label, clicks }) => ({ label, clicks })),
      suggestions: (prefixesOf.get(row.searchID) ?? []).map((prefix) => ({
        prefix,
        heading: descriptions.get(prefix.slice(0, 4)) ?? "",
        description: prefix.length > 4 ? (descriptions.get(prefix) ?? null) : null,
      })),
    }))
  }

  async decide(searchID: string, { status, codes = [] }: SearchDecision): Promise<void> {
    const prefixes = status === "validated" ? await this.assertPrefixes(codes) : []
    const updated = await this.db
      .update(productSearches)
      .set({
        status,
        codes: prefixes,
        decidedAt: status === "pending" ? null : sql`clock_timestamp()`,
      })
      .where(eq(productSearches.searchID, searchID))
      .returning({ searchID: productSearches.searchID })
    if (updated.length === 0) throw new NotFoundError("Recherche introuvable")
  }

  async delete(searchID: string): Promise<void> {
    const deleted = await this.db
      .delete(productSearches)
      .where(eq(productSearches.searchID, searchID))
      .returning({ searchID: productSearches.searchID })
    if (deleted.length === 0) throw new NotFoundError("Recherche introuvable")
  }

  /** The index compares headings: a chapter is too vague, and an unknown code has no rate. */
  private async assertPrefixes(codes: string[]): Promise<string[]> {
    const prefixes = [...new Set(codes.map((code) => codePrefix(code.padEnd(10, "0"))))]
    const known = await this.findDescriptions(prefixes)
    if (prefixes.length === 0 || prefixes.some((p) => p.length < 4 || !known.has(p))) {
      throw new BadRequestError("Choisissez au moins un code existant de 4 chiffres ou plus")
    }
    return prefixes
  }

  /** Official wording of each prefix that exists, and of its heading. */
  private async findDescriptions(prefixes: string[]): Promise<Map<string, string>> {
    if (prefixes.length === 0) return new Map()
    const codes = prefixes.flatMap((p) => [p, p.slice(0, 4)]).map((p) => p.padEnd(10, "0"))
    const lines = await this.db
      .select({ code: customsNomenclatures.code, description: customsNomenclatures.description })
      .from(customsNomenclatures)
      .where(inArray(customsNomenclatures.code, [...new Set(codes)]))
    return new Map(lines.map((line) => [codePrefix(line.code), line.description]))
  }

  /** No scheduler runs next to the API, so each new search clears the old ones. */
  private async forgetOldSearches(): Promise<void> {
    await this.db
      .delete(productSearches)
      .where(
        and(
          ne(productSearches.status, "validated"),
          eq(productSearches.searchCount, 1),
          lt(productSearches.lastSeenAt, sql`now() - make_interval(days => ${RETENTION_DAYS})`),
        ),
      )
  }
}
