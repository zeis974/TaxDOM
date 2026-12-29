import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { resolve } from "node:path"
import { gunzipSync, gzipSync } from "node:zlib"
import app from "@adonisjs/core/services/app"
import { getTableName, sql } from "drizzle-orm"
import type { NodePgDatabase } from "drizzle-orm/node-postgres"

import type * as schema from "#database/schema"
import {
  customsDutyRates,
  customsNomenclatures,
  origins,
  territories,
  transporters,
} from "#database/schema"

type DB = NodePgDatabase<typeof schema>

/** The tables the simulator needs besides the catalogue, with the order that keeps exports stable. */
const TABLES = [
  { table: origins, orderBy: "origin_name" },
  { table: territories, orderBy: "territory_name" },
  { table: transporters, orderBy: "transporter_name" },
  { table: customsNomenclatures, orderBy: "code" },
  { table: customsDutyRates, orderBy: "measure_id, territory" },
]

const BATCH_SIZE = 5000

/** Moves the reference data between a database and the files committed in `database/seeds`. */
export class ReferenceDataService {
  constructor(
    private db: DB,
    private directory = app.makePath("database/seeds/reference"),
  ) {}

  /** Writes every reference table to its file. Returns the row counts by table. */
  async export(): Promise<Record<string, number>> {
    mkdirSync(this.directory, { recursive: true })

    const counts: Record<string, number> = {}
    for (const { table, orderBy } of TABLES) {
      const name = getTableName(table)
      // `updated_at` would change every line of an export whose data did not
      const { rows } = await this.db.execute<{ line: string }>(
        sql`select (to_jsonb(row) - 'updated_at')::text as line from ${table} row order by ${sql.raw(orderBy)}`,
      )
      writeFileSync(this.fileOf(name), gzipSync(rows.map(({ line }) => line).join("\n")))
      counts[name] = rows.length
    }
    return counts
  }

  /**
   * Fills the empty tables and leaves the others alone: once the app runs, the dashboard is
   * where data changes. Returns the rows inserted by table, null when skipped.
   */
  async seed(): Promise<Record<string, number | null>> {
    return this.db.transaction(async (tx) => {
      const counts: Record<string, number | null> = {}
      for (const { table } of TABLES) {
        const name = getTableName(table)
        if ((await tx.$count(table)) > 0) {
          counts[name] = null
          continue
        }
        const lines = gunzipSync(readFileSync(this.fileOf(name)))
          .toString()
          .split("\n")
          // An export of an empty table is an empty file
          .filter(Boolean)
        for (let i = 0; i < lines.length; i += BATCH_SIZE) {
          const batch = `[${lines.slice(i, i + BATCH_SIZE).join(",")}]`
          await tx.execute(
            sql`insert into ${table} select * from jsonb_populate_recordset(null::${table}, ${batch}::jsonb)`,
          )
        }
        counts[name] = lines.length
      }
      return counts
    })
  }

  private fileOf(table: string): string {
    return resolve(this.directory, `${table}.jsonl.gz`)
  }
}
