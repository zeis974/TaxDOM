import { readFileSync } from "node:fs"
import { gunzipSync } from "node:zlib"
import app from "@adonisjs/core/services/app"
import { getTableName, sql } from "drizzle-orm"

import { db } from "#config/database"
import { taxSettings } from "#database/schema"

/** Loads the committed thresholds, so that specs check the amounts visitors get. */
export async function seedTaxRules() {
  const file = app.makePath("database/seeds/reference", `${getTableName(taxSettings)}.jsonl.gz`)
  const rows = `[${gunzipSync(readFileSync(file)).toString().split("\n").join(",")}]`
  await db.execute(
    sql`insert into ${taxSettings} select * from jsonb_populate_recordset(null::${taxSettings}, ${rows}::jsonb)`,
  )
}
