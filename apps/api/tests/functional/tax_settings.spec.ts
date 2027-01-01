import { test } from "@japa/runner"

import { db } from "#config/database"
import { taxSettings } from "#database/schema"
import { createAdminSession } from "#tests/helpers/auth"
import { truncateDatabase } from "#tests/helpers/database"
import { seedTaxRules } from "#tests/helpers/tax_rules"

const URL = "/v1/admin/tax-settings"

test.group("Tax settings", (group) => {
  group.each.setup(() => truncateDatabase())

  test("lists the committed amounts", async ({ client }) => {
    await seedTaxRules()

    const response = await client.get(URL).header("Cookie", await createAdminSession())

    response.assertStatus(200)
    response.assertBody([
      { key: "purchaseExemption", amount: 22 },
      { key: "euGiftExemption", amount: 400 },
      { key: "nonEuGiftExemption", amount: 45 },
      { key: "lowValueLimit", amount: 150 },
      { key: "lowValueDuty", amount: 3 },
    ])
  })

  test("changes an amount, or sets a missing one", async ({ client, assert }) => {
    const session = await createAdminSession()
    const save = (amount: number) =>
      client.put(`${URL}/purchaseExemption`).header("Cookie", session).json({ amount })

    for (const amount of [22, 30.5]) {
      const response = await save(amount)
      response.assertStatus(200)
      assert.deepEqual(await db.select().from(taxSettings), [{ key: "purchaseExemption", amount }])
    }

    const listed = await client.get(URL).header("Cookie", session)
    assert.deepEqual(listed.body().slice(0, 2), [
      { key: "purchaseExemption", amount: 30.5 },
      { key: "euGiftExemption", amount: null },
    ])
  })

  test("rejects an unknown key and an invalid amount", async ({ client, assert }) => {
    const session = await createAdminSession()
    const save = (key: string, amount: unknown) =>
      client.put(`${URL}/${key}`).header("Cookie", session).json({ amount })

    ;(await save("unknown", 10)).assertStatus(404)
    for (const amount of [-1, 22.005, null, "abc"]) {
      ;(await save("purchaseExemption", amount)).assertStatus(422)
    }
    assert.equal(await db.$count(taxSettings), 0)
  })

  test("is closed to visitors", async ({ client }) => {
    ;(await client.get(URL)).assertStatus(401)
    ;(await client.put(`${URL}/purchaseExemption`).json({ amount: 1 })).assertStatus(401)
  })
})
