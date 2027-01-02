import { and, inArray, isNotNull } from "drizzle-orm"
import type { NodePgDatabase } from "drizzle-orm/node-postgres"

import type * as schema from "#database/schema"
import { customsDutyRates } from "#database/schema"
import {
  attachPrefixesOf,
  type DerivedTax,
  DUTY_MEASURE_TYPES,
  type RateRow,
  RITA_TERRITORY_CODES,
  resolveDuty,
  resolveTaxes,
  TAX_MEASURE_TYPES,
} from "#services/RitaTaxRules"

type DB = NodePgDatabase<typeof schema>

export type ResolvedTaxes = {
  tva: number
  om: number
  omr: number
}

export type DetailedTaxes = ResolvedTaxes & {
  legalBasis: { tva: string | null; om: string | null; omr: string | null }
  collectedOn: string | null
}

/** Null unless the three rates are known: a partial total would pass for the real one. */
function completeTaxes({ tva, om, omr, ...derived }: DerivedTax): DetailedTaxes | null {
  if (tva === null || om === null || omr === null) return null
  return {
    tva,
    om,
    omr,
    legalBasis: {
      tva: derived.tvaLegalBasis,
      om: derived.omLegalBasis,
      omr: derived.omrLegalBasis,
    },
    collectedOn: derived.collectedOn,
  }
}

/** Reads the RITA rates of nomenclature codes and flattens them for one territory. */
export class RitaTaxResolverService {
  constructor(private db: DB) {}

  /**
   * TVA/OM/OMR of `code` in `territoryName` (our territory name, e.g. "REUNION"),
   * or null when the territory is unknown or RITA lacks one of the three rates.
   */
  async resolve(code: string, territoryName: string, date?: string): Promise<ResolvedTaxes | null> {
    return (await this.resolveMany([code], territoryName, date)).get(code) ?? null
  }

  /** Same as `resolve` for several codes in one query. Codes without rates are left out. */
  async resolveMany(
    codes: string[],
    territoryName: string,
    date?: string,
  ): Promise<Map<string, ResolvedTaxes>> {
    const detailed = await this.resolveDetailed(codes, territoryName, date)
    return new Map([...detailed].map(([code, { tva, om, omr }]) => [code, { tva, om, omr }]))
  }

  /** Same as `resolveMany`, with the legal basis and the crawl date of the rates. */
  async resolveDetailed(
    codes: string[],
    territoryName: string,
    date = new Date().toISOString().slice(0, 10),
  ): Promise<Map<string, DetailedTaxes>> {
    const resolved = new Map<string, DetailedTaxes>()
    const territory = RITA_TERRITORY_CODES[territoryName.toUpperCase()]
    if (!territory || codes.length === 0) return resolved

    const rowsOf = await this.findRows(codes, TAX_MEASURE_TYPES)

    for (const code of codes) {
      const derived = resolveTaxes(rowsOf(code), code, date).find((t) => t.territory === territory)
      const complete = derived && completeTaxes(derived)
      if (complete) resolved.set(code, complete)
    }

    return resolved
  }

  /** Customs duty (%) of each code, the same in every DOM. Codes without a plain one are left out. */
  async resolveDuties(
    codes: string[],
    date = new Date().toISOString().slice(0, 10),
  ): Promise<Map<string, number>> {
    const duties = new Map<string, number>()
    if (codes.length === 0) return duties

    const rowsOf = await this.findRows(codes, DUTY_MEASURE_TYPES)
    for (const code of codes) {
      const duty = resolveDuty(rowsOf(code), code, date)
      if (duty !== null) duties.set(code, duty)
    }
    return duties
  }

  /** Loads the rows of all codes at once, and returns a lookup of those covering a code. */
  private async findRows(codes: string[], measureTypes: string[]) {
    const rows = await this.db
      .select({
        measureType: customsDutyRates.measureType,
        territory: customsDutyRates.territory,
        attachPrefix: customsDutyRates.attachPrefix,
        cana: customsDutyRates.cana,
        country: customsDutyRates.country,
        rawRate: customsDutyRates.rawRate,
        legalBase: customsDutyRates.legalBase,
        startDate: customsDutyRates.startDate,
        endDate: customsDutyRates.endDate,
        crawledAt: customsDutyRates.crawledAt,
      })
      .from(customsDutyRates)
      .where(
        and(
          inArray(customsDutyRates.attachPrefix, [...new Set(codes.flatMap(attachPrefixesOf))]),
          inArray(customsDutyRates.measureType, measureTypes),
          isNotNull(customsDutyRates.rawRate),
        ),
      )
    const rowsByPrefix = Map.groupBy(rows as RateRow[], (row) => row.attachPrefix)

    return (code: string) =>
      attachPrefixesOf(code).flatMap((prefix) => rowsByPrefix.get(prefix) ?? [])
  }
}
