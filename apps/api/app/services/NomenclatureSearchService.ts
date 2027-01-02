import type { ResolvedCandidate } from "@taxdom/types"
import { and, eq, like, or, sql } from "drizzle-orm"
import type { NodePgDatabase } from "drizzle-orm/node-postgres"

import type * as schema from "#database/schema"
import { customsNomenclatures } from "#database/schema"
import { MAX_CANDIDATES } from "#services/ResolveProductService"
import { type ResolvedTaxes, RitaTaxResolverService } from "#services/RitaTaxResolverService"

type DB = NodePgDatabase<typeof schema>

type NomenclatureLine = {
  code: string
  description: string
  heading: string | null
}

/** Lines ranked in SQL before their rates are read: enough to fill the answer after filtering. */
const MATCH_LIMIT = 50
/** Official wordings quoted for one choice, when several lines share its rate. */
const MAX_WORDINGS = 3

/**
 * What a heading rules out, up to the end of the clause: "couteaux (autres que ceux du
 * n° 8208)" must not answer a search for what 8208 holds. Applied to unaccented text.
 */
const EXCLUSION_CLAUSE =
  // The elided form stops at a comma: "autres qu'à moteur, pinceaux et plumeaux" still sells brushes
  "(a l'exclusion|a l'exception|autres? que|n'incorporant pas|non compris|sauf)[^;)]*|autres? qu'[^,;)]*"

/** "8712003000" -> "87120030": codes are padded with pairs of zeros below their own level. */
export function codePrefix(code: string): string {
  return code.replace(/(00)+$/, "")
}

/** Rates shared by every declarable code under `prefix`, null when they differ or one is missing. */
function sharedRates<T extends ResolvedTaxes>(
  prefix: string,
  codes: string[],
  rates: Map<string, T>,
): T | null {
  const [first, ...others] = codes
    .filter((code) => code.startsWith(prefix))
    .map((code) => rates.get(code))
  if (!first) return null
  const isUniform = others.every(
    (r) => r && r.tva === first.tva && r.om === first.om && r.omr === first.omr,
  )
  return isUniform ? first : null
}

/** RITA encodes exponents, "n°" and code references as "cm$3", "n$o$s", "n!o!", "|8711|". */
function cleanDescription(description: string): string {
  const text = description
    .replace(/n[$!]o[$!]s/g, "nos")
    .replace(/!x!/g, "×")
    .replace(/n[$!]o[$!]?/g, "n°")
    .replace(/\$2/g, "²")
    .replace(/\$3/g, "³")
    .replaceAll("|", " ")
    .trim()
  return text.charAt(0).toUpperCase() + text.slice(1)
}

/** Searches the official nomenclature, for products the catalogue does not know. */
export class NomenclatureSearchService {
  constructor(private db: DB) {}

  /**
   * Official lines matching `query`, with their rates in the territory. A line is only
   * offered when every declarable code below it has the same rates: otherwise picking it
   * would not settle the tax.
   */
  async search(query: string, territoryName: string): Promise<ResolvedCandidate[]> {
    const lines = await this.findLines(query)
    if (lines.length === 0) return []

    const declarable = await this.db
      .select({ code: customsNomenclatures.code })
      .from(customsNomenclatures)
      .where(
        and(
          eq(customsNomenclatures.type, 1),
          or(...lines.map((line) => like(customsNomenclatures.code, `${codePrefix(line.code)}%`))),
        ),
      )
    const codes = declarable.map((row) => row.code)
    const rates = await new RitaTaxResolverService(this.db).resolveMany(codes, territoryName)

    const kept: string[] = []
    const candidates: ResolvedCandidate[] = []
    for (const line of lines) {
      const prefix = codePrefix(line.code)
      if (kept.some((other) => prefix.startsWith(other) || other.startsWith(prefix))) continue

      const taxes = sharedRates(prefix, codes, rates)
      if (!taxes) continue

      // Codes split by power or weight repeat the same wording ("tracteurs agricoles, à roues")
      const label = cleanDescription(line.description)
      const heading = line.heading && cleanDescription(line.heading)
      const isRepeated = candidates.some(
        (c) =>
          c.source === "nomenclature" &&
          c.label === label &&
          c.heading === heading &&
          JSON.stringify(c.taxes) === JSON.stringify(taxes),
      )
      if (isRepeated) continue

      kept.push(prefix)
      candidates.push({
        source: "nomenclature",
        nomenclatureCode: line.code,
        label,
        heading,
        taxes,
      })
      if (candidates.length === MAX_CANDIDATES) break
    }

    return candidates
  }

  /**
   * Lines for the prefixes found by the product index, under their everyday name. A prefix whose
   * codes have different rates gives one choice per rate, told apart by the official wording.
   */
  async offer(
    found: { prefix: string; name: string; isSettled?: boolean }[],
    territoryName: string,
  ): Promise<ResolvedCandidate[]> {
    if (found.length === 0) return []

    const lines = await this.linesUnder(found.map(({ prefix }) => prefix.slice(0, 4)))
    const codes = lines.filter((line) => line.type === 1).map((line) => line.code)
    const rates = await new RitaTaxResolverService(this.db).resolveMany(codes, territoryName)
    const descriptions = new Map(
      lines.map((line) => [line.code, cleanDescription(line.description)]),
    )
    const describe = (prefix: string) => descriptions.get(prefix.padEnd(10, "0"))

    /** Shortest prefixes that settle the tax, from `prefix` down. */
    const settle = (prefix: string): { prefix: string; taxes: ResolvedTaxes }[] => {
      const taxes = sharedRates(prefix, codes, rates)
      if (taxes) return [{ prefix, taxes }]
      const below = codes.filter((code) => code.startsWith(prefix) && prefix.length < code.length)
      return [...new Set(below.map((code) => code.slice(0, prefix.length + 2)))].flatMap(settle)
    }

    const choices = found.flatMap(({ prefix, name }) => {
      const byRates = Map.groupBy(settle(prefix), ({ taxes }) =>
        [taxes.tva, taxes.om, taxes.omr].join("/"),
      )
      // RITA has no rate for some lines: the others must then say what they cover
      const isWhole =
        byRates.size === 1 && codes.every((code) => !code.startsWith(prefix) || rates.has(code))
      return [...byRates.values()].map((group): ResolvedCandidate => {
        const wordings = new Set(group.map((line) => describe(line.prefix)).filter(Boolean))
        const listed = [...wordings].slice(0, MAX_WORDINGS).join(" ; ")
        return {
          source: "nomenclature",
          nomenclatureCode: group[0].prefix.padEnd(10, "0"),
          label: name.charAt(0).toUpperCase() + name.slice(1),
          heading: isWhole
            ? (describe(prefix.slice(0, 4)) ?? null)
            : listed + (wordings.size > MAX_WORDINGS ? " ; …" : ""),
          taxes: group[0].taxes,
        }
      })
    })
    // A confirmed code must not be pushed out by the rates of another one
    return found[0].isSettled ? choices : choices.slice(0, MAX_CANDIDATES)
  }

  private linesUnder(prefixes: string[]) {
    return this.db.query.customsNomenclatures.findMany({
      where: or(...prefixes.map((prefix) => like(customsNomenclatures.code, `${prefix}%`))),
      columns: { code: true, description: true, type: true },
      orderBy: customsNomenclatures.code,
    })
  }

  /**
   * Lines whose own description holds every word of the query, closest wording first.
   * Chapters are too broad to be offered, and so are the qualifiers listed without their
   * parent ("de laine" straight under a heading): their wording alone is misleading.
   */
  private async findLines(query: string): Promise<NomenclatureLine[]> {
    // Unaccented, "à" is no longer a stop word and every line would have to hold an "a"
    const words = query.toLowerCase().replace(/(?<!\p{L})[aà](?!\p{L})/gu, " ")
    const tsQuery = sql`plainto_tsquery('french', unaccent(${words}))`
    const vector = (text: ReturnType<typeof sql>) => sql`to_tsvector('french', ${text})`
    const description = sql`unaccent(lower(line.description))`
    const included = sql`regexp_replace(matched.text, ${EXCLUSION_CLAUSE}, '', 'g')`

    const { rows } = await this.db.execute<NomenclatureLine>(sql`
      select matched.code, matched.description, heading.description as heading
      from (
        select line.*, ${description} as text
        from customs_nomenclatures line
        where line.parent_code is not null and ${vector(description)} @@ ${tsQuery}
      ) as matched
      join customs_nomenclatures parent on parent.code = matched.parent_code
      left join customs_nomenclatures heading
        on heading.code = rpad(left(matched.code, 4), 10, '0') and heading.code <> matched.code
      -- Under a lost label, a capitalised line still names a product, "de laine" does not
      where (matched.alinea - parent.alinea <= 1 or matched.description ~ '^[[:upper:]]')
        and ${vector(included)} @@ ${tsQuery}
      order by ts_rank_cd(${vector(included)}, ${tsQuery}, 2) desc, matched.alinea, matched.code
      limit ${MATCH_LIMIT}
    `)
    return rows
  }
}
