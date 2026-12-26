import { test } from "@japa/runner"

import { db } from "#config/database"
import { transporters } from "#database/schema"
import { createAdminSession } from "#tests/helpers/auth"
import { truncateDatabase } from "#tests/helpers/database"

function seedTransporters() {
  return db
    .insert(transporters)
    .values([{ transporterName: "CHRONOPOST" }, { transporterName: "COLISSIMO" }])
    .returning()
}

test.group("Admin transporters conflicts", (group) => {
  group.each.setup(() => truncateDatabase())

  test("returns 409 when renaming a transporter to an existing name", async ({
    client,
    assert,
  }) => {
    const [, second] = await seedTransporters()
    const session = await createAdminSession()

    const response = await client
      .patch(`/v1/admin/transporters/${second.transporterID}`)
      .header("Cookie", session)
      .json({ transporterName: "chronopost" })

    response.assertStatus(409)
    response.assertBodyContains({
      error: { code: "CONFLICT", message: "Un transporteur avec ce nom existe déjà" },
    })
    const names = (await db.select().from(transporters)).map((row) => row.transporterName)
    assert.sameMembers(names, ["CHRONOPOST", "COLISSIMO"])
  })

  test("accepts a transporter keeping its own name", async ({ client }) => {
    const [first] = await seedTransporters()
    const session = await createAdminSession()

    const response = await client
      .patch(`/v1/admin/transporters/${first.transporterID}`)
      .header("Cookie", session)
      .json({ transporterName: "chronopost", available: false })

    response.assertStatus(200)
  })
})
