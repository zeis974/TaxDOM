import { readdirSync, readFileSync } from "node:fs"
import { resolve } from "node:path"
import { and, eq, inArray, lt, sql } from "drizzle-orm"
import type { NodePgDatabase } from "drizzle-orm/node-postgres"
import type * as schema from "#database/schema"
import { customsDutyRates } from "#database/schema"
import { attachPrefixesOf } from "#services/RitaTaxRules"

type DB = NodePgDatabase<typeof schema>

const DATA_DIR =
  process.env.RITA_RATES_DATA_PATH ?? resolve(process.cwd(), "../../tools/data/rita/rates")

const BATCH_SIZE = 500

const rateKey = (row: { measureID: string; territory: string }) =>
  `${row.measureID}|${row.territory}`

export type ScrapedRate = {
  measureID: string
  domain: string
  measureType: string
  attachPrefix: string
  cana: string | null
  country: string | null
  excludedCountries: string | null
  rate: number | null
  rawRate: string
  taxCode: string | null
  legalBase: string | null
  startDate: string | null
  endDate: string | null
  territory: string
  crawledAt: string
}

export type RateChange = {
  measureID: string
  territory: string
  before: string | null
  after: string | null
}

export type ImportResult = {
  files: number
  rows: number
  inserted: number
  changed: RateChange[]
  pruned: number
}

function toISODate(french: string | null): string | null {
  if (!french) return null
  const [day, month, year] = french.split("/")
  return year ? `${year}-${month}-${day}` : null
}

export class RitaRatesService {
  constructor(
    private db: DB,
    private dataDir = DATA_DIR,
  ) {}

  /** Deduplicated by (measureID, territory), newest crawl first: a measure attaching
   *  above the queried code shows up in every batch that touched its subtree.
   *  `codes` lists the nomenclature codes those batches queried. */
  readExports(): { files: number; rows: Map<string, ScrapedRate>; codes: string[] } {
    const files = readdirSync(this.dataDir).filter(
      (f) => f.startsWith("batch_") && f.endsWith(".json"),
    )
    const rows = new Map<string, ScrapedRate>()
    const codes: string[] = []

    for (const file of files) {
      const parsed = JSON.parse(readFileSync(resolve(this.dataDir, file), "utf-8"))
      codes.push(...(parsed.codes as string[]))
      for (const row of parsed.rows as ScrapedRate[]) {
        const kept = rows.get(rateKey(row))
        if (!kept || row.crawledAt >= kept.crawledAt) rows.set(rateKey(row), row)
      }
    }

    return { files: files.length, rows, codes }
  }

  async import(options: { prune?: boolean } = {}): Promise<ImportResult> {
    const { files, rows, codes } = this.readExports()
    if (rows.size === 0) {
      throw new Error(
        `No rate export found in ${this.dataDir} — run tools/scrape_rita_rates.py first`,
      )
    }

    // A crawl resumed the next day leaves two dates in the export; pruning on
    // either of them would delete the half stamped with the other.
    const dates = [...new Set([...rows.values()].map((row) => row.crawledAt))].sort()
    if (options.prune && dates.length > 1) {
      throw new Error(
        `Export spans several crawl dates (${dates.join(", ")}) — ` +
          "re-crawl from an empty rates directory before pruning",
      )
    }

    return this.db.transaction(async (tx) => {
      const existing = new Map(
        (
          await tx
            .select({
              measureID: customsDutyRates.measureID,
              territory: customsDutyRates.territory,
              rate: customsDutyRates.rate,
              rawRate: customsDutyRates.rawRate,
            })
            .from(customsDutyRates)
        ).map((r) => [rateKey(r), r.rate ?? r.rawRate]),
      )

      const changed: RateChange[] = []
      let inserted = 0

      for (const [key, row] of rows) {
        const after = row.rate === null ? row.rawRate : String(row.rate)
        if (!existing.has(key)) {
          inserted++
        } else if (Number(existing.get(key)) !== row.rate && existing.get(key) !== after) {
          changed.push({
            measureID: row.measureID,
            territory: row.territory,
            before: existing.get(key) ?? null,
            after,
          })
        }
      }

      const values = [...rows.values()].map((row) => ({
        measureID: row.measureID,
        territory: row.territory,
        domain: row.domain,
        measureType: row.measureType,
        attachPrefix: row.attachPrefix,
        cana: row.cana,
        country: row.country,
        excludedCountries: row.excludedCountries,
        rate: row.rate === null ? null : String(row.rate),
        rawRate: row.rawRate,
        taxCode: row.taxCode,
        legalBase: row.legalBase,
        startDate: toISODate(row.startDate),
        endDate: toISODate(row.endDate),
        crawledAt: row.crawledAt,
        updatedAt: new Date(),
      }))

      for (let i = 0; i < values.length; i += BATCH_SIZE) {
        await tx
          .insert(customsDutyRates)
          .values(values.slice(i, i + BATCH_SIZE))
          .onConflictDoUpdate({
            target: [customsDutyRates.measureID, customsDutyRates.territory],
            set: {
              domain: sql`excluded.domain`,
              measureType: sql`excluded.measure_type`,
              attachPrefix: sql`excluded.attach_prefix`,
              cana: sql`excluded.cana`,
              country: sql`excluded.country`,
              excludedCountries: sql`excluded.excluded_countries`,
              rate: sql`excluded.rate`,
              rawRate: sql`excluded.raw_rate`,
              taxCode: sql`excluded.tax_code`,
              legalBase: sql`excluded.legal_base`,
              startDate: sql`excluded.start_date`,
              endDate: sql`excluded.end_date`,
              crawledAt: sql`excluded.crawled_at`,
              updatedAt: sql`excluded.updated_at`,
            },
          })
      }

      const pruned = options.prune ? await this.prune(tx, codes, dates[0]) : 0

      return { files, rows: rows.size, inserted, changed, pruned }
    })
  }

  /**
   * Deletes the rates older than the crawl that it should have returned: those
   * attached to a prefix of a queried code. A partial crawl leaves the rest alone.
   */
  private async prune(tx: DB, codes: string[], crawledAt: string): Promise<number> {
    const covered = new Set(codes.flatMap(attachPrefixesOf))
    const older = await tx
      .select({
        measureID: customsDutyRates.measureID,
        territory: customsDutyRates.territory,
        attachPrefix: customsDutyRates.attachPrefix,
      })
      .from(customsDutyRates)
      .where(lt(customsDutyRates.crawledAt, crawledAt))
    const stale = older.filter((row) => covered.has(row.attachPrefix))

    for (const [territory, group] of Map.groupBy(stale, (row) => row.territory)) {
      for (let i = 0; i < group.length; i += BATCH_SIZE) {
        const ids = group.slice(i, i + BATCH_SIZE).map((row) => row.measureID)
        await tx
          .delete(customsDutyRates)
          .where(
            and(
              eq(customsDutyRates.territory, territory),
              inArray(customsDutyRates.measureID, ids),
            ),
          )
      }
    }

    return stale.length
  }
}
