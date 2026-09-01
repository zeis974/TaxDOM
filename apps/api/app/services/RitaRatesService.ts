import { readdirSync, readFileSync } from "node:fs"
import { resolve } from "node:path"
import { eq, lt, sql } from "drizzle-orm"
import type { NodePgDatabase } from "drizzle-orm/node-postgres"
import { v7 as uuidv7 } from "uuid"
import type * as schema from "#database/schema"
import { customsDutyRates, ritaSyncRuns } from "#database/schema"

type DB = NodePgDatabase<typeof schema>

const DATA_DIR =
  process.env.RITA_RATES_DATA_PATH ?? resolve(process.cwd(), "../../tools/data/rita/rates")

const BATCH_SIZE = 500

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
  constructor(private db: DB) {}

  /** Deduplicated by (measureID, territory) — a measure attaching above the queried
   *  code shows up in every batch that touched its subtree. */
  readExports(): { files: number; rows: Map<string, ScrapedRate> } {
    const files = readdirSync(DATA_DIR).filter((f) => f.startsWith("batch_") && f.endsWith(".json"))
    const rows = new Map<string, ScrapedRate>()

    for (const file of files) {
      const parsed = JSON.parse(readFileSync(resolve(DATA_DIR, file), "utf-8"))
      for (const row of parsed.rows as ScrapedRate[]) {
        rows.set(`${row.measureID}|${row.territory}`, row)
      }
    }

    return { files: files.length, rows }
  }

  async import(options: { prune?: boolean } = {}): Promise<ImportResult> {
    const runID = uuidv7()
    await this.db
      .insert(ritaSyncRuns)
      .values({ id: runID, startedAt: new Date(), status: "running" })

    try {
      const { files, rows } = this.readExports()
      if (rows.size === 0) {
        throw new Error(
          `No rate export found in ${DATA_DIR} — run tools/scrape_rita_rates.py first`,
        )
      }

      const existing = new Map(
        (
          await this.db
            .select({
              measureID: customsDutyRates.measureID,
              territory: customsDutyRates.territory,
              rate: customsDutyRates.rate,
              rawRate: customsDutyRates.rawRate,
            })
            .from(customsDutyRates)
        ).map((r) => [`${r.measureID}|${r.territory}`, r.rate ?? r.rawRate]),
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
        await this.db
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

      let pruned = 0
      if (options.prune) {
        // A crawl resumed the next day leaves two dates in the export; pruning on
        // either of them would delete the half stamped with the other.
        const dates = new Set([...rows.values()].map((row) => row.crawledAt))
        if (dates.size > 1) {
          throw new Error(
            `Export spans several crawl dates (${[...dates].sort().join(", ")}) — ` +
              "re-crawl from an empty rates directory before pruning",
          )
        }
        const crawledAt = [...dates][0]
        const deleted = await this.db
          .delete(customsDutyRates)
          .where(lt(customsDutyRates.crawledAt, crawledAt))
          .returning({ measureID: customsDutyRates.measureID })
        pruned = deleted.length
      }

      await this.db
        .update(ritaSyncRuns)
        .set({ finishedAt: new Date(), rowsImported: rows.size, status: "ok" })
        .where(eq(ritaSyncRuns.id, runID))

      return { files, rows: rows.size, inserted, changed, pruned }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      await this.db
        .update(ritaSyncRuns)
        .set({ finishedAt: new Date(), rowsImported: 0, status: "error", errorMessage: message })
        .where(eq(ritaSyncRuns.id, runID))
      throw error
    }
  }
}
