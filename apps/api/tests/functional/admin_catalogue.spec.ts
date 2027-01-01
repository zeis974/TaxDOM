import { test } from "@japa/runner"

import { db } from "#config/database"
import { categories, origins, products, taxes, territories } from "#database/schema"
import { createAdminSession } from "#tests/helpers/auth"
import { truncateDatabase } from "#tests/helpers/database"

async function seedCategoryWithProduct() {
  const [tax] = await db.insert(taxes).values({ tva: "8.50", om: "2.00", omr: "1.50" }).returning()
  const [category] = await db
    .insert(categories)
    .values({ categoryName: "ELECTRONIQUE", taxID: tax.taxID })
    .returning()
  await db.insert(origins).values({ originName: "FRANCE", isEU: true })
  await db.insert(territories).values({ territoryName: "REUNION" })

  await db.insert(products).values({
    productName: "ROUTEUR WIFI",
    categoryID: category.categoryID,
  })

  return category
}

test.group("Admin categories", (group) => {
  group.each.setup(() => truncateDatabase())

  test("exposes taxes and the product count", async ({ client, assert }) => {
    const category = await seedCategoryWithProduct()
    const session = await createAdminSession()

    const response = await client.get("/v1/admin/categories").header("Cookie", session)

    response.assertStatus(200)
    const body = response.body()
    assert.lengthOf(body, 1)
    assert.equal(body[0].categoryID, category.categoryID)
    assert.deepEqual(body[0].taxes, { tva: 8.5, om: 2, omr: 1.5 })
    assert.equal(body[0].relatedProducts, 1)
    assert.notProperty(body[0], "tax")
  })

  test("rejects a non-uuid category id with 400", async ({ client }) => {
    const session = await createAdminSession()

    const response = await client.get("/v1/admin/categories/not-a-uuid").header("Cookie", session)

    response.assertStatus(400)
    response.assertBodyContains({ error: { code: "BAD_REQUEST" } })
  })
})

test.group("Admin origins", (group) => {
  group.each.setup(() => truncateDatabase())

  test("stops serving cached taxes once the origin is disabled", async ({ client }) => {
    await seedCategoryWithProduct()
    const [origin] = await db.select().from(origins)
    const session = await createAdminSession()
    const lookup = { product: "ROUTEUR WIFI", origin: "FRANCE", territory: "REUNION" }

    const cached = await client
      .post("/v1/public/products/taxes")
      .header("X-Api-Key", "test-api-key")
      .json(lookup)
    cached.assertStatus(200)

    const disable = await client
      .patch(`/v1/admin/origins/${origin.originID}`)
      .header("Cookie", session)
      .json({ available: false })
    disable.assertStatus(200)

    const response = await client
      .post("/v1/public/products/taxes")
      .header("X-Api-Key", "test-api-key")
      .json(lookup)
    response.assertStatus(404)
  })
})

test.group("Admin products", (group) => {
  group.each.setup(() => truncateDatabase())

  test("lists recent products with their category name", async ({ client, assert }) => {
    await seedCategoryWithProduct()
    const session = await createAdminSession()

    const response = await client.get("/v1/admin/products/recent").header("Cookie", session)

    response.assertStatus(200)
    const [recent] = response.body().recent_products
    assert.equal(recent.productName, "ROUTEUR WIFI")
    assert.equal(recent.categoryName, "ELECTRONIQUE")
  })

  test("pages through products created at the same time by descending ID", async ({
    client,
    assert,
  }) => {
    const category = await seedCategoryWithProduct()
    const session = await createAdminSession()
    // Older than the product above, and equal to each other, as seeded products are
    const createdAt = new Date("2020-01-01T00:00:00Z")
    const tied = await db
      .insert(products)
      .values(
        ["CLAVIER", "SOURIS", "ECRAN"].map((productName) => ({
          productName,
          categoryID: category.categoryID,
          createdAt,
        })),
      )
      .returning()

    const listed: string[] = []
    for (const page of [1, 2]) {
      const response = await client
        .get(`/v1/admin/products?page=${page}&limit=2`)
        .header("Cookie", session)
      response.assertStatus(200)
      listed.push(...response.body().data.map((p: { productName: string }) => p.productName))
    }

    const byDescendingID = tied.sort((a, b) => b.productID.localeCompare(a.productID))
    assert.deepEqual(listed, ["ROUTEUR WIFI", ...byDescendingID.map((p) => p.productName)])
  })

  test("rejects an invalid page instead of paginating with NaN", async ({ client }) => {
    const session = await createAdminSession()

    const response = await client.get("/v1/admin/products?page=abc").header("Cookie", session)

    response.assertStatus(422)
    response.assertBodyContains({ error: { code: "VALIDATION_ERROR" } })
  })

  test("rejects a fractional page", async ({ client }) => {
    const session = await createAdminSession()

    const response = await client.get("/v1/admin/products?page=1.5").header("Cookie", session)

    response.assertStatus(422)
  })

  test("rejects limits above 100", async ({ client }) => {
    const session = await createAdminSession()

    const response = await client.get("/v1/admin/products?limit=101").header("Cookie", session)

    response.assertStatus(422)
  })

  test("rejects a non-uuid product id with 400", async ({ client }) => {
    const session = await createAdminSession()

    const response = await client.get("/v1/admin/products/not-a-uuid").header("Cookie", session)

    response.assertStatus(400)
    response.assertBodyContains({ error: { code: "BAD_REQUEST" } })
  })
})
