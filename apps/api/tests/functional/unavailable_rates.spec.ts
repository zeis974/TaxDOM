import type { ApiClient } from "@japa/api-client"
import { test } from "@japa/runner"
import { eq } from "drizzle-orm"

import { db } from "#config/database"
import {
  categories,
  customsDutyRates,
  origins,
  products,
  taxes,
  territories,
} from "#database/schema"
import { truncateDatabase } from "#tests/helpers/database"

const PRICED = "8517130000"
const UNPRICED = "8518300090"

async function seedCatalogue() {
  const [tax] = await db.insert(taxes).values({ tva: "8", om: "8", omr: "8" }).returning()
  await db.insert(origins).values({ originName: "FRANCE", isEU: true })
  await db.insert(territories).values({ territoryName: "REUNION" })

  for (const [categoryName, productName, nomenclatureCode] of [
    ["Téléphonie", "CHARGEUR SECTEUR", PRICED],
    ["Audio", "CHARGEUR DE CASQUE", UNPRICED],
    ["Divers", "BOUGIE PARFUMÉE", null],
  ] as const) {
    const [category] = await db
      .insert(categories)
      .values({ categoryName, taxID: tax.taxID })
      .returning()
    await db
      .insert(products)
      .values({ productName, categoryID: category.categoryID, nomenclatureCode })
  }

  await db.insert(customsDutyRates).values(
    [
      ["OEA", "REUNI", PRICED, "4 %"],
      ["ORA", "REUNI", PRICED, "2.5 %"],
      ["TVA", "MGPRE", "85", "8.5 %"],
    ].map(([measureType, territory, attachPrefix, rawRate]) => ({
      measureID: `${measureType}-${attachPrefix}`,
      territory,
      domain: "IMPORT",
      measureType,
      attachPrefix,
      rawRate,
      crawledAt: "2026-09-01",
    })),
  )
}

async function resolve(client: ApiClient, name: string) {
  const response = await client
    .post("/v1/public/products/resolve")
    .header("X-Api-Key", "test-api-key")
    .json({ name, origin: "FRANCE", territory: "REUNION" })
  response.assertStatus(200)
  return response.body()
}

test.group("Unavailable rates", (group) => {
  group.each.setup(async () => {
    await truncateDatabase()
    await seedCatalogue()
  })

  test("names a recognised product without giving it rates", async ({ assert, client }) => {
    const body = await resolve(client, "chargeur de casque")

    assert.equal(body.resolvedLabel, "CHARGEUR DE CASQUE")
    assert.notProperty(body, "taxes")
    assert.isEmpty(body.candidates)
  })

  test("keeps a candidate without rates next to the others", async ({ assert, client }) => {
    const body = await resolve(client, "chargeur")

    const byCategory = Object.fromEntries(
      body.candidates.map((c: { categoryName: string; taxes?: object }) => [
        c.categoryName,
        c.taxes,
      ]),
    )
    assert.deepEqual(byCategory, { Téléphonie: { om: 4, omr: 2.5, tva: 8.5 }, Audio: undefined })
  })

  test("keeps the category rates of a product without code", async ({ assert, client }) => {
    const body = await resolve(client, "bougie parfumée")

    assert.deepEqual(body.taxes, { om: 8, omr: 8, tva: 8 })
  })

  test("refuses to price a coded product RITA has no rate for", async ({ client }) => {
    const response = await client
      .post("/v1/public/products/taxes")
      .header("X-Api-Key", "test-api-key")
      .json({ product: "CHARGEUR DE CASQUE", origin: "FRANCE", territory: "REUNION" })

    response.assertStatus(404)
    response.assertBodyContains({ error: { code: "RATES_UNAVAILABLE" } })
  })

  test("keeps the category rates when the category only has a code prefix", async ({
    assert,
    client,
  }) => {
    await db
      .update(categories)
      .set({ nomenclatureCode: "8517" })
      .where(eq(categories.categoryName, "Divers"))

    const product = await resolve(client, "bougie parfumée")
    assert.deepEqual(product.taxes, { om: 8, omr: 8, tva: 8 })

    const [{ categoryID }] = await db
      .select({ categoryID: categories.categoryID })
      .from(categories)
      .where(eq(categories.categoryName, "Divers"))
    await db.insert(products).values({ productName: "BOUGIE CHAUFFE-PLAT", categoryID })

    const candidates = await resolve(client, "bougie")
    assert.deepEqual(candidates.candidates[0].taxes, { om: 8, omr: 8, tva: 8 })
  })

  test("refuses to price a product whose category code has no rate", async ({ client }) => {
    await db
      .update(categories)
      .set({ nomenclatureCode: UNPRICED })
      .where(eq(categories.categoryName, "Divers"))

    const response = await client
      .post("/v1/public/products/taxes")
      .header("X-Api-Key", "test-api-key")
      .json({ product: "BOUGIE PARFUMÉE", origin: "FRANCE", territory: "REUNION" })

    response.assertStatus(404)
    response.assertBodyContains({ error: { code: "RATES_UNAVAILABLE" } })
  })
})
