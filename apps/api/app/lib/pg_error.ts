import { DrizzleQueryError } from "drizzle-orm"
import { DatabaseError } from "pg"

/** Drizzle wraps driver errors, so the Postgres error code is on `cause`. */
function pgErrorCode(err: unknown): string | undefined {
  if (err instanceof DrizzleQueryError && err.cause instanceof DatabaseError) {
    return err.cause.code
  }
  return undefined
}

/** Since Postgres 18, `ON DELETE RESTRICT` raises 23001 instead of 23503. */
export function isForeignKeyViolation(err: unknown): boolean {
  const code = pgErrorCode(err)
  return code === "23001" || code === "23503"
}

export function isUniqueViolation(err: unknown): boolean {
  return pgErrorCode(err) === "23505"
}
