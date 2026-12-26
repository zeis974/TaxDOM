import { test } from "@japa/runner"

import { db } from "#config/database"
import { categories, origins, products, taxes, territories } from "#database/schema"
import { createAdminSession } from "#tests/helpers/auth"
import { truncateDatabase } from "#tests/helpers/database"

async function seedProduct() {
  const [tax] = await db.insert(taxes).values({ tva: "8.50", om: "2.00", omr: "1.50" }).returning()
  const [category] = await db
    .insert(categories)
    .values({ categoryName: "ELECTRONIQUE", taxID: tax.taxID })
    .returning()
  const [origin] = await db.insert(origins).values({ originName: "FRANCE", isEU: true }).returning()
  const [territory] = await db.insert(territories).values({ territoryName: "REUNION" }).returning()

  const [product] = await db
    .insert(products)
    .values({
      productName: "ROUTEUR WIFI",
      categoryID: category.categoryID,
      originID: origin.originID,
      territoryID: territory.territoryID,
    })
    .returning()

  return product
}

test.group("Public territories", (group) => {
  group.each.setup(() => truncateDatabase())

  test("lists available territories sorted by name", async ({ client }) => {
    await db
      .insert(territories)
      .values([
        { territoryName: "REUNION" },
        { territoryName: "GUADELOUPE" },
        { territoryName: "MAYOTTE", available: false },
      ])

    const response = await client.get("/v1/public/territories")

    response.assertStatus(200)
    response.assertBody([{ name: "GUADELOUPE" }, { name: "REUNION" }])
  })

  test("does not require an api key for GET requests", async ({ client }) => {
    const response = await client.get("/v1/public/territories")

    response.assertStatus(200)
    response.assertBody([])
  })
})

test.group("Admin territories", (group) => {
  group.each.setup(() => truncateDatabase())

  test("rejects requests without a session", async ({ client }) => {
    const response = await client.get("/v1/admin/territories")

    response.assertStatus(401)
    response.assertBody({ error: "Unauthorized access" })
  })

  test("returns 409 when deleting a territory used by a product", async ({ client, assert }) => {
    const { territoryID } = await seedProduct()
    const session = await createAdminSession()

    const response = await client
      .delete(`/v1/admin/territories/${territoryID}`)
      .header("Cookie", session)

    response.assertStatus(409)
    response.assertBodyContains({
      error: {
        code: "CONFLICT",
        message: "Impossible de supprimer le territoire car il est utilisé par des produits",
      },
    })
    assert.lengthOf(await db.select().from(territories), 1)
  })

  test("returns 409 when creating a territory with an existing name", async ({
    client,
    assert,
  }) => {
    await db.insert(territories).values({ territoryName: "REUNION" })
    const session = await createAdminSession()

    const response = await client
      .post("/v1/admin/territories")
      .header("Cookie", session)
      .json({ territoryName: "reunion" })

    response.assertStatus(409)
    response.assertBodyContains({
      error: { code: "CONFLICT", message: "Un territoire avec ce nom existe déjà" },
    })
    assert.lengthOf(await db.select().from(territories), 1)
  })

  test("returns 409 when renaming a territory to an existing name", async ({ client }) => {
    const [first] = await db
      .insert(territories)
      .values([{ territoryName: "GUADELOUPE" }, { territoryName: "REUNION" }])
      .returning()
    const session = await createAdminSession()

    const response = await client
      .patch(`/v1/admin/territories/${first.territoryID}`)
      .header("Cookie", session)
      .json({ territoryName: "reunion" })

    response.assertStatus(409)
    response.assertBodyContains({
      error: { code: "CONFLICT", message: "Un territoire avec ce nom existe déjà" },
    })
  })
})
