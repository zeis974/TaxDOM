import { readFileSync } from "node:fs"
import { gunzipSync } from "node:zlib"
import app from "@adonisjs/core/services/app"
import { getTableName, sql } from "drizzle-orm"

import { db } from "#config/database"
import {
  taxSettings,
  transporterFlowEdges,
  transporterFlowNodes,
  transporters,
} from "#database/schema"

/**
 * Loads the committed thresholds and carrier fees, so that specs check the amounts visitors get.
 * Every carrier is offered.
 */
export async function seedTaxRules() {
  for (const table of [taxSettings, transporters, transporterFlowNodes, transporterFlowEdges]) {
    const file = app.makePath("database/seeds/reference", `${getTableName(table)}.jsonl.gz`)
    const rows = `[${gunzipSync(readFileSync(file)).toString().split("\n").join(",")}]`
    await db.execute(
      sql`insert into ${table} select * from jsonb_populate_recordset(null::${table}, ${rows}::jsonb)`,
    )
  }
  await db.update(transporters).set({ available: true })
}
