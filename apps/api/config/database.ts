import { drizzle } from "drizzle-orm/node-postgres"
import { Pool } from "pg"

import * as schema from "../database/schema.js"
import env from "../start/env.js"

export const pool = new Pool({
  connectionString: env.get("DB_URL"),
  ssl: env.get("NODE_ENV") === "production",
  // Fail fast instead of holding the request open while Postgres is unreachable.
  connectionTimeoutMillis: 5_000,
})

export const db = drizzle({ client: pool, schema })
