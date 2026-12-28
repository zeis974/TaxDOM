import app from "@adonisjs/core/services/app"
import limiter from "@adonisjs/limiter/services/main"
import redis from "@adonisjs/redis/services/main"
import { getTableName, is, sql } from "drizzle-orm"
import { migrate } from "drizzle-orm/node-postgres/migrator"
import { PgTable } from "drizzle-orm/pg-core"

import { db } from "#config/database"
import * as authSchema from "#database/auth-schema"
import * as schema from "#database/schema"
import env from "#start/env"

const schemaExports: unknown[] = [...Object.values(schema), ...Object.values(authSchema)]

const tableNames = schemaExports
  .filter((value): value is PgTable => is(value, PgTable))
  .map((table) => `"${getTableName(table)}"`)

const databaseName = new URL(env.get("DB_URL")).pathname.slice(1)

/**
 * An exported DB_URL takes precedence over `.env.test`, so refuse to reset or truncate anything
 * that is not a dedicated test database.
 */
function assertTestDatabase() {
  if (!databaseName.endsWith("_test")) {
    throw new Error(`Refusing to run tests against "${databaseName}": expected a *_test database`)
  }
}

/**
 * Drizzle counterpart of `testUtils.db().migrate()`. Starts from an empty database, so a schema
 * change without its migration fails the suite.
 */
export async function migrateDatabase() {
  assertTestDatabase()

  await db.execute(sql`DROP SCHEMA IF EXISTS drizzle CASCADE`)
  await db.execute(sql`DROP SCHEMA IF EXISTS public CASCADE`)
  await db.execute(sql`CREATE SCHEMA public`)
  await migrate(db, { migrationsFolder: app.makePath("database/migrations") })
}

/**
 * Drizzle counterpart of `testUtils.db().truncate()`, meant for `group.each.setup()`. Also
 * resets the in-memory rate limiters so throttled routes start every test with a full quota,
 * and flushes the test Redis db so no cached tax rate outlives the rows it was computed from.
 */
export async function truncateDatabase() {
  assertTestDatabase()
  if (env.get("REDIS_DB", 0) === 0) {
    throw new Error("Refusing to flush Redis db 0 (the dev cache): set REDIS_DB in .env.test")
  }
  await db.execute(sql.raw(`TRUNCATE ${tableNames.join(", ")} RESTART IDENTITY CASCADE`))
  await limiter.clear(["memory"])
  await redis.flushdb()
}
