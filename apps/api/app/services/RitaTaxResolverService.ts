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

/** Reads the RITA rates of a nomenclature code and flattens them for one territory. */
export class RitaTaxResolverService {
  constructor(private db: DB) {}

  /**
   * TVA/OM/OMR of `code` in `territoryName` (our territory name, e.g. "REUNION"),
   * or null when the territory is unknown or RITA lacks one of the three rates.
   */
  async resolve(
    code: string,
    territoryName: string,
    date = new Date().toISOString().slice(0, 10),
  ): Promise<ResolvedTaxes | null> {
    const territory = RITA_TERRITORY_CODES[territoryName.toUpperCase()]
    if (!territory) return null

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
          inArray(customsDutyRates.attachPrefix, attachPrefixesOf(code)),
          inArray(customsDutyRates.measureType, TAX_MEASURE_TYPES),
          isNotNull(customsDutyRates.rawRate),
        ),
      )

    const derived = resolveTaxes(rows as RateRow[], code, date).find(
      (t) => t.territory === territory,
    )
    if (!derived || derived.tva === null || derived.om === null || derived.omr === null) {
      return null
    }

    return { tva: derived.tva, om: derived.om, omr: derived.omr }
  }
}
