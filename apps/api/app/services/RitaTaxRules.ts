/**
 * Turns RITA's raw duty rate rows into the flat TVA/OM/OMR triplet the simulator
 * needs. Kept free of database imports so the rules can be exercised on their
 * own.
 */

/** The five DOM, by RITA territory code. */
export const DOM_TERRITORIES = ["REUNI", "GUADE", "MARTI", "GUYAN", "MAYOT"] as const
export type DomTerritory = (typeof DOM_TERRITORIES)[number]

/** Our `territories.territory_name` values, mapped to RITA territory codes. */
export const RITA_TERRITORY_CODES: Record<string, DomTerritory> = {
  REUNION: "REUNI",
  GUADELOUPE: "GUADE",
  MARTINIQUE: "MARTI",
  GUYANE: "GUYAN",
  MAYOTTE: "MAYOT",
}

/** The measure types `deriveTaxes` reads. */
export const TAX_MEASURE_TYPES = ["OEA", "ORA", "TVA"]

/** The subset of a `customsDutyRates` row the rules need. */
export type RateRow = {
  measureType: string
  territory: string
  attachPrefix: string
  cana: string | null
  rawRate: string
  legalBase: string | null
  startDate: string | null
  endDate: string | null
  crawledAt: string
}

/**
 * RITA groups the three DOM inside the VAT scope under MGPRE; Guyane and
 * Mayotte are out of scope (CGI art. 294-1) and carry a NAPPL row instead.
 * `deriveTaxes` cross-checks that: a territory can never be both.
 */
const TVA_GROUPS: Record<string, readonly DomTerritory[]> = {
  MGPRE: ["GUADE", "MARTI", "REUNI"],
}

export type DerivedTax = {
  territory: DomTerritory
  tva: number | null
  om: number | null
  omr: number | null
  omLegalBasis: string | null
  omrLegalBasis: string | null
}

/** "25,5 %" and "25.5 %" -> 25.5; "NAPPL", "Conditions", "" -> null. */
function parseRate(rate: string): number | null {
  const match = /^(\d+(?:[.,]\d+)?)\s*%$/.exec(rate.trim())
  return match ? Number(match[1].replace(",", ".")) : null
}

/**
 * Code to price a product with: its own, or the full code of its category. A shorter category
 * code is a prefix that classifies products, so it prices none of them.
 */
export function pricingCode(
  productCode: string | null | undefined,
  categoryCode: string | null,
): string | null {
  return productCode ?? (categoryCode?.length === 10 ? categoryCode : null)
}

/** Every prefix a measure can attach to for `code`, from "" (all codes) to the code itself. */
export function attachPrefixesOf(code: string): string[] {
  return Array.from({ length: code.length + 1 }, (_, i) => code.slice(0, i))
}

/**
 * Keeps the rows that apply to `code` on `date` (ISO). RITA attaches a measure to a
 * chapter, a heading or the exact code, so a row applies when its prefix covers the code.
 */
export function rowsForCode(rows: RateRow[], code: string, date: string): RateRow[] {
  return rows.filter(
    (r) =>
      code.startsWith(r.attachPrefix) &&
      (r.startDate === null || r.startDate <= date) &&
      (r.endDate === null || r.endDate >= date),
  )
}

/**
 * The most specific row: the longest attach prefix wins, then the preferred CANA.
 * A measure on the exact code overrides the chapter-wide one it refines. Between
 * equally specific rows the newest measure wins: an import without `--prune`
 * keeps the ones RITA has since replaced.
 */
function mostSpecific<T extends { row: RateRow }>(
  candidates: T[],
  preferredCana: string,
): T | undefined {
  return candidates.toSorted(
    (a, b) =>
      b.row.attachPrefix.length - a.row.attachPrefix.length ||
      Number((b.row.cana ?? "") === preferredCana) - Number((a.row.cana ?? "") === preferredCana) ||
      (b.row.startDate ?? "").localeCompare(a.row.startDate ?? "") ||
      b.row.crawledAt.localeCompare(a.row.crawledAt),
  )[0]
}

/**
 * Nominal rate of a measure type for one territory.
 *
 * Z002 is RITA's "autres produits" catch-all — the rate an import that matches
 * no specific CANA falls into, so it wins over an unconditioned row when both
 * exist (2202100000 in Réunion has Z002 at 25,5 % and a bare 2018 délibération
 * at 0 %). Every other CANA is a conditioned reduced rate and is left to
 * `customsDutyRates`.
 */
function nominalRate(
  rows: RateRow[],
  measureType: string,
  territory: string,
): { rate: number; legalBasis: string | null } | null {
  const candidates = rows
    .filter((r) => r.measureType === measureType && r.territory === territory)
    .filter((r) => r.cana === "" || r.cana === "Z002" || r.cana === null)
    .map((r) => ({ row: r, rate: parseRate(r.rawRate) }))
    .filter((c): c is { row: RateRow; rate: number } => c.rate !== null)

  const chosen = mostSpecific(candidates, "Z002")
  return chosen ? { rate: chosen.rate, legalBasis: chosen.row.legalBase } : null
}

/**
 * VAT row of a territory, direct or through its group. An unconditioned row wins;
 * V002 ("autres") carries the general rate when RITA splits a heading by CANA
 * (8523 in MGPRE: V002 at 8,5 %, V084 at 2,1 %).
 */
function tvaRow(rows: RateRow[], territory: DomTerritory): RateRow | undefined {
  const usable = rows
    .filter((r) => r.measureType === "TVA")
    .filter((r) => !r.cana || r.cana === "V002")
    .filter((r) => parseRate(r.rawRate) !== null || r.rawRate === "NAPPL")

  const direct = usable.filter((r) => r.territory === territory)
  const grouped = usable.filter((r) => TVA_GROUPS[r.territory]?.includes(territory))

  // A territory cannot be out of VAT scope and inherit a group rate: report no
  // VAT for it rather than pick one, the simulator then uses its fallback.
  const outOfScope = direct.some((r) => r.rawRate === "NAPPL")
  if (outOfScope && grouped.some((r) => parseRate(r.rawRate) !== null)) return undefined

  return mostSpecific(
    [...direct, ...grouped].map((row) => ({ row })),
    "",
  )?.row
}

/**
 * Flattens RITA's duty rate rows into one TVA/OM/OMR triplet per DOM. Expects rows
 * already narrowed to one code, see `resolveTaxes`.
 */
export function deriveTaxes(rows: RateRow[]): DerivedTax[] {
  return DOM_TERRITORIES.map((territory) => {
    const tva = tvaRow(rows, territory)
    const om = nominalRate(rows, "OEA", territory)
    const omr = nominalRate(rows, "ORA", territory)

    return {
      territory,
      // NAPPL means out of scope, which is a real 0 for the simulator; null
      // means RITA published no VAT measure at all.
      tva: tva ? (parseRate(tva.rawRate) ?? 0) : null,
      om: om?.rate ?? null,
      omr: omr?.rate ?? null,
      omLegalBasis: om?.legalBasis ?? null,
      omrLegalBasis: omr?.legalBasis ?? null,
    }
  })
}

/** TVA/OM/OMR per DOM for a nomenclature code on a given ISO date. */
export function resolveTaxes(rows: RateRow[], code: string, date: string): DerivedTax[] {
  return deriveTaxes(rowsForCode(rows, code, date))
}
