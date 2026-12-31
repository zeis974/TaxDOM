import { and, inArray, isNotNull } from "drizzle-orm"
import type { NodePgDatabase } from "drizzle-orm/node-postgres"

import type * as schema from "#database/schema"
import { customsDutyRates } from "#database/schema"
import {
  attachPrefixesOf,
  type RateRow,
  RITA_TERRITORY_CODES,
  resolveTaxes,
  TAX_MEASURE_TYPES,
} from "#services/RitaTaxRules"

type DB = NodePgDatabase<typeof schema>

export type ResolvedTaxes = {
  tva: number
  om: number
  omr: number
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
    date = new Date().toISOString().slice(0, 10),
  ): Promise<Map<string, ResolvedTaxes>> {
    const resolved = new Map<string, ResolvedTaxes>()
    const territory = RITA_TERRITORY_CODES[territoryName.toUpperCase()]
    if (!territory || codes.length === 0) return resolved

    const rows = await this.db
      .select({
        measureType: customsDutyRates.measureType,
        territory: customsDutyRates.territory,
        attachPrefix: customsDutyRates.attachPrefix,
        cana: customsDutyRates.cana,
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
          inArray(customsDutyRates.measureType, TAX_MEASURE_TYPES),
          isNotNull(customsDutyRates.rawRate),
        ),
      )
    const rowsByPrefix = Map.groupBy(rows as RateRow[], (row) => row.attachPrefix)

    for (const code of codes) {
      const codeRows = attachPrefixesOf(code).flatMap((prefix) => rowsByPrefix.get(prefix) ?? [])
      const derived = resolveTaxes(codeRows, code, date).find((t) => t.territory === territory)
      if (!derived || derived.tva === null || derived.om === null || derived.omr === null) continue
      resolved.set(code, { tva: derived.tva, om: derived.om, omr: derived.omr })
    }

    return resolved
  }
}
