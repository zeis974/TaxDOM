import { test } from "@japa/runner"
import { eq } from "drizzle-orm"

import { db } from "#config/database"
import {
  categories,
  customsDutyRates,
  customsNomenclatures,
  origins,
  products,
  taxes,
  territories,
} from "#database/schema"
import { CatalogueCategoriesService } from "#services/CatalogueCategoriesService"
import { ProductService } from "#services/ProductService"
import { truncateDatabase } from "#tests/helpers/database"

const CPU = "8542311900"
const BOARD = "8473302000"

async function seedCatalogue() {
  const [tax] = await db.insert(taxes).values({ tva: "8", om: "8", omr: "8" }).returning()
  const [category] = await db
    .insert(categories)
    .values({ categoryName: "Téléphonie", taxID: tax.taxID, nomenclatureCode: BOARD })
    .returning()
  await db.insert(origins).values({ originName: "CHINE" })
  await db.insert(territories).values({ territoryName: "REUNION" })
  const relations = {
    categoryID: category.categoryID,
  }
  await db.insert(products).values([
    { ...relations, productName: "CARTE MÈRE", nomenclatureCode: BOARD },
    { ...relations, productName: "PROCESSEUR (CPU)", nomenclatureCode: CPU },
  ])
  return relations
}

test.group("Catalogue categories", (group) => {
  group.each.setup(() => truncateDatabase())

  test("reuses categories and products whatever their casing, and creates the missing ones", async ({
    assert,
  }) => {
    await seedCatalogue()
    await db.insert(customsNomenclatures).values({
      code: BOARD,
      description: "Cartes",
      alinea: 0,
      type: 1,
      chapter: 84,
      validAt: "2026-01-01",
    })
    const service = new CatalogueCategoriesService(db)
    const entry = {
      categoryName: "Téléphonie",
      nomenclatureCode: BOARD,
      products: { "Carte mère": { code: BOARD, aliases: ["motherboard"] }, RAM: { code: BOARD } },
    }

    const first = await service.apply([entry])
    const second = await service.apply([entry])

    assert.deepEqual(first, { categoriesCreated: [], productsCreated: 1, productsUpdated: 1 })
    assert.deepEqual(second, { categoriesCreated: [], productsCreated: 0, productsUpdated: 2 })
    const rows = await db.select().from(categories)
    assert.deepEqual(
      rows.map((row) => row.categoryName),
      ["TÉLÉPHONIE"],
    )
    const board = await db.query.products.findFirst({
      where: eq(products.productName, "CARTE MÈRE"),
    })
    assert.deepEqual(board?.aliases, ["motherboard"])
  })

  test("a new category keeps the tax row of the products it takes over", async ({ assert }) => {
    await db.insert(taxes).values({ tva: "1", om: "1", omr: "1" })
    const relations = await seedCatalogue()
    await db.insert(customsNomenclatures).values({
      code: BOARD,
      description: "Cartes",
      alinea: 0,
      type: 1,
      chapter: 84,
      validAt: "2026-01-01",
    })

    await new CatalogueCategoriesService(db).apply([
      {
        categoryName: "Composants",
        nomenclatureCode: BOARD,
        products: { "Carte mère": { code: BOARD } },
      },
    ])

    const current = await db.query.categories.findFirst({
      where: eq(categories.categoryID, relations.categoryID),
    })
    const created = await db.query.categories.findFirst({
      where: eq(categories.categoryName, "COMPOSANTS"),
    })
    assert.equal(created?.taxID, current?.taxID)
  })

  test("refuses a code that cannot be declared", async ({ assert }) => {
    await assert.rejects(
      () =>
        new CatalogueCategoriesService(db).apply([
          { categoryName: "Audio", nomenclatureCode: BOARD, products: {} },
        ]),
      /non déclarables : 8473302000/,
    )
  })

  test("accepts a product code unlike the category's representative code", async ({ assert }) => {
    const relations = await seedCatalogue()

    const product = await new ProductService(db).create({
      ...relations,
      productName: "Boîtier",
      nomenclatureCode: "8473308000",
    })

    assert.equal(product.nomenclatureCode, "8473308000")
  })

  test("prices one product row at each territory's rates, whatever the origin", async ({
    client,
    assert,
  }) => {
    await seedCatalogue()
    await db.insert(territories).values({ territoryName: "GUADELOUPE" })
    await db.insert(origins).values({ originName: "FRANCE", isEU: true })
    const rate = (
      measureType: string,
      territory: string,
      attachPrefix: string,
      rawRate: string,
    ) => ({
      measureID: `${measureType}-${attachPrefix}`,
      territory,
      domain: "OCTROIMER",
      measureType,
      attachPrefix,
      rawRate,
      crawledAt: "2026-09-01",
    })
    await db
      .insert(customsDutyRates)
      .values([
        rate("OEA", "GUADE", BOARD, "4 %"),
        rate("ORA", "GUADE", BOARD, "2 %"),
        rate("OEA", "GUADE", CPU, "9 %"),
        rate("ORA", "GUADE", CPU, "1 %"),
        rate("OEA", "REUNI", CPU, "6.5 %"),
        rate("ORA", "REUNI", CPU, "2.5 %"),
        rate("TVA", "MGPRE", "8", "8.5 %"),
      ])
    const expected = {
      GUADELOUPE: { om: 9, omr: 1, tva: 8.5 },
      REUNION: { om: 6.5, omr: 2.5, tva: 8.5 },
    }

    for (const [territory, taxes] of Object.entries(expected)) {
      for (const origin of ["CHINE", "FRANCE"]) {
        const direct = await client
          .post("/v1/public/products/taxes")
          .header("X-Api-Key", "test-api-key")
          .json({ product: "PROCESSEUR (CPU)", origin, territory })
        direct.assertStatus(200)
        assert.deepEqual(direct.body().taxes, taxes)

        const resolved = await client
          .post("/v1/public/products/resolve")
          .header("X-Api-Key", "test-api-key")
          .json({ name: "PROCESSEUR (CPU)", origin, territory })
        resolved.assertStatus(200)
        assert.equal(resolved.body().resolvedLabel, "PROCESSEUR (CPU)")
        assert.deepEqual(resolved.body().taxes, taxes)
      }
    }
  })
})
