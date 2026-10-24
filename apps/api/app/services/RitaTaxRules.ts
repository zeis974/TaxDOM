/**
 * Turns RITA's raw duty rate rows into the flat TVA/OM/OMR triplet the simulator
 * needs. Kept free of database imports so the rules can be exercised on their
 * own.
 */

/** The five DOM, by RITA territory code. */
export const DOM_TERRITORIES = ["REUNI", "GUADE", "MARTI", "GUYAN", "MAYOT"] as const
export type DomTerritory = (typeof DOM_TERRITORIES)[number]

/** The subset of a `customsDutyRates` row `deriveTaxes` needs. */
export type RateRow = {
  measureType: string
  territory: string
  cana: string | null
  rawRate: string
  legalBase: string | null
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

  const chosen = candidates.find((c) => c.row.cana === "Z002") ?? candidates[0]
  return chosen ? { rate: chosen.rate, legalBasis: chosen.row.legalBase } : null
}

/** Flattens RITA's duty rate rows into one TVA/OM/OMR triplet per DOM. */
export function deriveTaxes(rows: RateRow[]): DerivedTax[] {
  const tvaRows = rows.filter((r) => r.measureType === "TVA")

  return DOM_TERRITORIES.map((territory) => {
    const direct = tvaRows.find((r) => r.territory === territory)
    const grouped = tvaRows.find((r) => TVA_GROUPS[r.territory]?.includes(territory))

    // A territory out of VAT scope cannot also inherit a group rate.
    if (direct?.rawRate === "NAPPL" && grouped && parseRate(grouped.rawRate) !== null) {
      throw new Error(
        `${territory}: RITA reports both NAPPL and ${grouped.territory} at ${grouped.rawRate}`,
      )
    }

    const tvaRow = direct ?? grouped
    const om = nominalRate(rows, "OEA", territory)
    const omr = nominalRate(rows, "ORA", territory)

    return {
      territory,
      // NAPPL means out of scope, which is a real 0 for the simulator; null
      // means RITA published no VAT measure at all.
      tva: tvaRow ? (parseRate(tvaRow.rawRate) ?? (tvaRow.rawRate === "NAPPL" ? 0 : null)) : null,
      om: om?.rate ?? null,
      omr: omr?.rate ?? null,
      omLegalBasis: om?.legalBasis ?? null,
      omrLegalBasis: omr?.legalBasis ?? null,
    }
  })
}
