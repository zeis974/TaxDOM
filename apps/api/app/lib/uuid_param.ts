import { BadRequestError } from "#exceptions/ServiceErrors"

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * Primary keys are UUIDs (v7 from the app, possibly v4 for rows created
 * elsewhere). Checking route params before querying turns a malformed id
 * (Postgres error 22P02) into a 400.
 */
export function assertUuidParam(value: unknown, message: string): string {
  if (typeof value !== "string" || !UUID_REGEX.test(value)) {
    throw new BadRequestError(message)
  }
  return value
}
