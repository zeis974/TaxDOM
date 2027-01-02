import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { resolve } from "node:path"
import { gunzipSync, gzipSync } from "node:zlib"
import app from "@adonisjs/core/services/app"
import { getTableName, sql } from "drizzle-orm"
import type { NodePgDatabase } from "drizzle-orm/node-postgres"

import type * as schema from "#database/schema"
import {
  categories,
  customsDutyRates,
  customsNomenclatures,
  origins,
  products,
  taxes,
  taxSettings,
  territories,
  transporterFlowEdges,
  transporterFlowNodes,
  transporters,
} from "#database/schema"
import {
  CatalogueCategoriesService,
  type CatalogueCategory,
} from "#services/CatalogueCategoriesService"

type DB = NodePgDatabase<typeof schema>

/** The tables the simulator needs besides the catalogue, with the order that keeps exports stable. */
// `collate "C"` so that the order does not depend on the collation of the database
const TABLES = [
  { table: origins, orderBy: 'origin_name collate "C"' },
  { table: territories, orderBy: 'territory_name collate "C"' },
  // The code needs every one of these rows: those missing are added to a filled table
  { table: taxSettings, orderBy: 'key collate "C"', addMissingRows: true },
  // Placeholder rates of the categories, only read for a product without customs code
  { table: taxes, orderBy: "tax_id" },
  { table: transporters, orderBy: 'transporter_name collate "C", transporter_id' },
  // A database filled before the fees existed may lack some carriers: their flows are left out
  {
    table: transporterFlowNodes,
    orderBy: "node_id",
    onlyWhere: sql`transporter_id in (select transporter_id from transporters)`,
  },
  {
    table: transporterFlowEdges,
    orderBy: "edge_id",
    onlyWhere: sql`source_node_id in (select node_id from transporter_flow_nodes)`,
  },
  { table: customsNomenclatures, orderBy: 'code collate "C"' },
  { table: customsDutyRates, orderBy: 'measure_id collate "C", territory collate "C"' },
]

const BATCH_SIZE = 5000

/** Moves the reference data between a database and the files committed in `database/seeds`. */
export class ReferenceDataService {
  constructor(
    private db: DB,
    private directory = app.makePath("database/seeds/reference"),
  ) {}

  /**
   * Writes every reference table to its file. Returns the row counts by table. Writes nothing
   * if a table is empty, so that the committed data is not replaced by an empty file.
   */
  async export(): Promise<Record<string, number>> {
    const exports: { name: string; lines: string[] }[] = []
    for (const { table, orderBy } of TABLES) {
      // `updated_at` would change every line of an export whose data did not
      const { rows } = await this.db.execute<{ line: string }>(
        sql`select (to_jsonb(row) - 'updated_at')::text as line from ${table} row order by ${sql.raw(orderBy)}`,
      )
      exports.push({ name: getTableName(table), lines: rows.map(({ line }) => line) })
    }

    const empty = exports.filter(({ lines }) => lines.length === 0).map(({ name }) => name)
    if (empty.length > 0) {
      throw new Error(`Export annulé, tables vides : ${empty.join(", ")}`)
    }

    mkdirSync(this.directory, { recursive: true })
    const counts: Record<string, number> = {}
    for (const { name, lines } of exports) {
      writeFileSync(this.fileOf(name), gzipSync(lines.join("\n")))
      counts[name] = lines.length
    }
    return counts
  }

  /**
   * Fills the empty tables, catalogue included, and leaves the others alone: once the app runs,
   * the dashboard is where data changes. Tax settings are the exception: a missing one is added,
   * a saved one is kept. Returns the rows inserted by table, null when none.
   */
  async seed(
    catalogue?: CatalogueCategory[],
    warn: (message: string) => void = () => {},
  ): Promise<Record<string, number | null>> {
    const filled = await this.db.transaction(async (tx) => {
      const counts: Record<string, number | null> = {}
      for (const { table, addMissingRows, onlyWhere } of TABLES) {
        const name = getTableName(table)
        if (!addMissingRows && (await tx.$count(table)) > 0) {
          counts[name] = null
          continue
        }
        const lines = gunzipSync(readFileSync(this.fileOf(name)))
          .toString()
          .split("\n")
        const onConflict = addMissingRows ? sql`on conflict do nothing` : sql``
        const filter = onlyWhere ? sql`where ${onlyWhere}` : sql``
        let inserted = 0
        for (let i = 0; i < lines.length; i += BATCH_SIZE) {
          const batch = `[${lines.slice(i, i + BATCH_SIZE).join(",")}]`
          const { rowCount } = await tx.execute(
            sql`insert into ${table} select * from jsonb_populate_recordset(null::${table}, ${batch}::jsonb) ${filter} ${onConflict}`,
          )
          inserted += rowCount ?? 0
        }
        counts[name] = inserted || null
      }
      return counts
    })

    if ((await this.db.$count(products)) > 0) return { ...filled, products: null }
    if ((await this.db.$count(categories)) > 0) {
      warn("Catalogue ignoré : des catégories existent déjà. Lancez catalogue:categories.")
      return { ...filled, products: null }
    }
    const service = new CatalogueCategoriesService(this.db)
    const entries = catalogue ?? service.readSeed()
    // A nomenclature imported in part must not make the whole command fail
    const missing = await service.undeclarableCodes(entries)
    if (missing.length > 0) {
      warn(
        `Catalogue ignoré, codes absents de la nomenclature : ${missing.join(", ")}. Importez-la avec rita:sync (ou remplacez dans le catalogue les codes qu'elle a retirés), puis lancez catalogue:categories.`,
      )
      return { ...filled, products: null }
    }
    const { productsCreated } = await service.apply(entries)
    return { ...filled, products: productsCreated }
  }

  private fileOf(table: string): string {
    return resolve(this.directory, `${table}.jsonl.gz`)
  }
}
