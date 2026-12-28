import { test } from "@japa/runner"

import { db } from "#config/database"
import { origins } from "#database/schema"
import { createAdminSession } from "#tests/helpers/auth"
import { truncateDatabase } from "#tests/helpers/database"

test.group("Admin origins conflicts", (group) => {
  group.each.setup(() => truncateDatabase())

  test("returns 409 when creating an origin with an existing name", async ({ client, assert }) => {
    await db.insert(origins).values({ originName: "CHINE" })
    const session = await createAdminSession()

    const response = await client
      .post("/v1/admin/origins")
      .header("Cookie", session)
      .json({ originName: "chine", isEU: false })

    response.assertStatus(409)
    response.assertBodyContains({
      error: { code: "CONFLICT", message: "Une origine avec ce nom existe déjà" },
    })
    assert.lengthOf(await db.select().from(origins), 1)
  })

  test("returns 409 when renaming an origin to an existing name", async ({ client }) => {
    const [first] = await db
      .insert(origins)
      .values([{ originName: "CHINE" }, { originName: "FRANCE" }])
      .returning()
    const session = await createAdminSession()

    const response = await client
      .patch(`/v1/admin/origins/${first.originID}`)
      .header("Cookie", session)
      .json({ originName: "france" })

    response.assertStatus(409)
    response.assertBodyContains({
      error: { code: "CONFLICT", message: "Une origine avec ce nom existe déjà" },
    })
  })
})
