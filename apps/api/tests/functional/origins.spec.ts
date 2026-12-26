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

test.group("Admin origins conflicts", (group) => {
  group.each.setup(() => truncateDatabase())

  test("returns 409 when deleting an origin used by a product", async ({ client, assert }) => {
    const { originID } = await seedProduct()
    const session = await createAdminSession()

    const response = await client.delete(`/v1/admin/origins/${originID}`).header("Cookie", session)

    response.assertStatus(409)
    response.assertBodyContains({
      error: {
        code: "CONFLICT",
        message: "Impossible de supprimer l'origine car elle est utilisée par des produits",
      },
    })
    assert.lengthOf(await db.select().from(origins), 1)
  })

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
