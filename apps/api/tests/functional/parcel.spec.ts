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
import { seedTaxRules } from "#tests/helpers/tax_rules"

function rate(
  measureType: string,
  territory: string,
  attachPrefix: string,
  rawRate: string,
  cana: string | null = null,
) {
  return {
    measureID: `${measureType}-${attachPrefix}-${cana ?? "none"}`,
    territory,
    domain: measureType === "TVA" ? "FISCALITES" : "OCTROIMER",
    measureType,
    attachPrefix,
    cana,
    rawRate,
    startDate: "2022-01-01",
    crawledAt: "2026-09-01",
  }
}

async function seedCatalogue() {
  const [tax] = await db.insert(taxes).values({ tva: "8", om: "8", omr: "8" }).returning()
  const [category] = await db
    .insert(categories)
    .values({ categoryName: "Informatique", taxID: tax.taxID })
    .returning()
  await db.insert(origins).values({ originName: "CHINE" })
  await db.insert(territories).values({ territoryName: "REUNION" })

  const common = {
    categoryID: category.categoryID,
  }
  await db.insert(products).values([
    { ...common, productName: "SMARTPHONE", nomenclatureCode: "8517130000" },
    { ...common, productName: "CASQUE AUDIO (FILAIRE)", nomenclatureCode: "8518300090" },
    { ...common, productName: "SANS CODE" },
  ])

  await db
    .insert(customsDutyRates)
    .values([
      rate("OEA", "REUNI", "8517130000", "4 %", "Z002"),
      rate("ORA", "REUNI", "8517130000", "2.5 %", "Z002"),
      rate("OEA", "REUNI", "8518300090", "10.5 %", "Z002"),
      rate("ORA", "REUNI", "8518300090", "2.5 %", "Z002"),
      rate("TVA", "MGPRE", "85", "8.5 %"),
    ])
}

function parcel(productList: { name: string; price: number }[], deliveryPrice = 40) {
  return {
    customer: "Non",
    deliveryPrice,
    origin: "CHINE",
    products: productList,
    territory: "REUNION",
    transporter: "COLISSIMO",
  }
}

test.group("Parcel simulator", (group) => {
  group.each.setup(async () => {
    await truncateDatabase()
    await seedCatalogue()
    await seedTaxRules()
  })

  test("taxes each product at its own RITA rates", async ({ client }) => {
    const response = await client
      .post("/v1/public/simulator/parcel")
      .header("X-Api-Key", "test-api-key")
      .json(
        parcel([
          { name: "SMARTPHONE", price: 200 },
          { name: "CASQUE AUDIO (FILAIRE)", price: 200 },
        ]),
      )

    response.assertStatus(200)
    // Bases of 220 each once delivery is spread: OM 8.8 + 23.1, OMR 5.5 + 5.5, TVA 37.4.
    response.assertBodyContains({
      dutyPrice: 440,
      totalTaxes: 32 + 11 + 37,
      amounts: { om: 32, omr: 11, tva: 37 },
      taxes: { om: 7.25, omr: 2.5, tva: 8.5 },
    })
  })

  test("falls back to the category taxes for a product without code", async ({ client }) => {
    const response = await client
      .post("/v1/public/simulator/parcel")
      .header("X-Api-Key", "test-api-key")
      .json(parcel([{ name: "SANS CODE", price: 100 }], 25))

    response.assertStatus(200)
    response.assertBodyContains({ totalTaxes: 30, taxes: { om: 8, omr: 8, tva: 8 } })
  })

  test("accepts a parcel with free delivery", async ({ client }) => {
    const response = await client
      .post("/v1/public/simulator/parcel")
      .header("X-Api-Key", "test-api-key")
      .json(parcel([{ name: "SMARTPHONE", price: 100 }], 0))

    response.assertStatus(200)
    response.assertBodyContains({ dutyPrice: 100, totalTaxes: 4 + 3 + 9 })
  })

  test("names the products it has no rate for", async ({ client }) => {
    await db
      .update(products)
      .set({ nomenclatureCode: "6109100010" })
      .where(eq(products.productName, "SANS CODE"))

    const response = await client
      .post("/v1/public/simulator/parcel")
      .header("X-Api-Key", "test-api-key")
      .json(
        parcel([
          { name: "SMARTPHONE", price: 200 },
          { name: "SANS CODE", price: 10 },
        ]),
      )

    response.assertStatus(404)
    response.assertBodyContains({
      error: { code: "RATES_UNAVAILABLE", message: "Taux non disponibles pour ce DOM : SANS CODE" },
    })
  })

  test("keeps the category taxes when the category only has a code prefix", async ({ client }) => {
    await db.update(categories).set({ nomenclatureCode: "8517" })

    const response = await client
      .post("/v1/public/simulator/parcel")
      .header("X-Api-Key", "test-api-key")
      .json(parcel([{ name: "SANS CODE", price: 100 }], 25))

    response.assertStatus(200)
    response.assertBodyContains({ totalTaxes: 30, taxes: { om: 8, omr: 8, tva: 8 } })
  })

  test("ignores a disabled namesake", async ({ client }) => {
    const [tax] = await db.select().from(taxes)
    // Sorts before "Informatique", so it would win without the availability filter
    const [category] = await db
      .insert(categories)
      .values({ categoryName: "Accessoires", taxID: tax.taxID })
      .returning()
    await db.insert(products).values({
      productName: "SMARTPHONE",
      categoryID: category.categoryID,
      nomenclatureCode: "6109100010",
      available: false,
    })

    const response = await client
      .post("/v1/public/simulator/parcel")
      .header("X-Api-Key", "test-api-key")
      .json(parcel([{ name: "SMARTPHONE", price: 100 }], 0))

    response.assertStatus(200)
    response.assertBodyContains({ totalTaxes: 4 + 3 + 9 })
  })

  test("rejects a parcel holding a disabled product", async ({ client }) => {
    await db.update(products).set({ available: false }).where(eq(products.productName, "SANS CODE"))

    const response = await client
      .post("/v1/public/simulator/parcel")
      .header("X-Api-Key", "test-api-key")
      .json(parcel([{ name: "SANS CODE", price: 100 }]))

    response.assertStatus(404)
    response.assertBodyContains({ error: { code: "NOT_FOUND" } })
  })

  test("rejects a parcel holding an unknown product", async ({ client }) => {
    const response = await client
      .post("/v1/public/simulator/parcel")
      .header("X-Api-Key", "test-api-key")
      .json(
        parcel([
          { name: "SMARTPHONE", price: 200 },
          { name: "INCONNU", price: 10 },
        ]),
      )

    response.assertStatus(404)
  })
})
