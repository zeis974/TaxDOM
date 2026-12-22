import { makeSignature } from "better-auth/crypto"
import { v7 as uuidv7 } from "uuid"

import { auth } from "#config/auth"
import { db } from "#config/database"
import { session, user } from "#database/auth-schema"

/** Must match `ADMIN_EMAILS` in `.env.test`. */
const ADMIN_EMAIL = "admin@example.com"

/**
 * Seeds an admin user and a live session row, then signs its token the way
 * Better Auth does. Returns a ready-to-send `Cookie` header value: the API
 * client's `.cookie()` helper percent-encodes the signature, which Better Auth
 * rejects.
 */
export async function createAdminSession(): Promise<string> {
  const userID = uuidv7()
  const token = uuidv7()

  await db.insert(user).values({
    id: userID,
    name: "Test Admin",
    email: ADMIN_EMAIL,
    emailVerified: true,
  })
  await db.insert(session).values({
    id: uuidv7(),
    token,
    userId: userID,
    expiresAt: new Date(Date.now() + 3_600_000),
  })

  const context = await auth.$context
  const signature = await makeSignature(token, context.secret)

  return `${context.authCookies.sessionToken.name}=${token}.${signature}`
}
