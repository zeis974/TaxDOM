import { test } from "@japa/runner"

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
  const [origin] = await db.insert(origins).values({ originName: "CHINE" }).returning()
  const [territory] = await db.insert(territories).values({ territoryName: "REUNION" }).returning()
  const relations = {
    categoryID: category.categoryID,
    originID: origin.originID,
    territoryID: territory.territoryID,
  }
  await db.insert(products).values([
    { ...relations, productName: "CARTE MÈRE", nomenclatureCode: BOARD },
    { ...relations, productName: "PROCESSEUR (CPU)", nomenclatureCode: CPU },
  ])
  return relations
}

test.group("Catalogue categories", (group) => {
  group.each.setup(() => truncateDatabase())

  test("reuses a category whatever its casing", async ({ assert }) => {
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
      products: { "CARTE MÈRE": BOARD },
    }

    await service.apply([entry])
    const result = await service.apply([entry])

    assert.isEmpty(result.categoriesCreated)
    const rows = await db.select().from(categories)
    assert.deepEqual(
      rows.map((row) => row.categoryName),
      ["TÉLÉPHONIE"],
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

  test("prices a product without a row for the territory at its own code", async ({ client }) => {
    await seedCatalogue()
    await db.insert(territories).values({ territoryName: "GUADELOUPE" })
    const rate = (measureType: string, attachPrefix: string, rawRate: string) => ({
      measureID: `${measureType}-${attachPrefix}`,
      territory: measureType === "TVA" ? "MGPRE" : "GUADE",
      domain: "OCTROIMER",
      measureType,
      attachPrefix,
      rawRate,
      crawledAt: "2026-09-01",
    })
    await db
      .insert(customsDutyRates)
      .values([
        rate("OEA", BOARD, "4 %"),
        rate("ORA", BOARD, "2 %"),
        rate("OEA", CPU, "9 %"),
        rate("ORA", CPU, "1 %"),
        rate("TVA", "8", "8.5 %"),
      ])

    const response = await client
      .post("/v1/public/products/resolve")
      .header("X-Api-Key", "test-api-key")
      .json({ name: "PROCESSEUR (CPU)", origin: "CHINE", territory: "GUADELOUPE" })

    response.assertStatus(200)
    response.assertBodyContains({ taxes: { om: 9, omr: 1, tva: 8.5 } })
  })
})
