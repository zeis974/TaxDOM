import type { ApiClient } from "@japa/api-client"
import { test } from "@japa/runner"
import { eq, sql } from "drizzle-orm"

import { db } from "#config/database"
import {
  categories,
  customsDutyRates,
  customsNomenclatures,
  origins,
  products,
  taxes,
  taxSettings,
  territories,
  transporterFlowNodes,
  transporters,
} from "#database/schema"
import { truncateDatabase } from "#tests/helpers/database"
import { seedTaxRules } from "#tests/helpers/tax_rules"

function rate(measureType: string, territory: string, attachPrefix: string, rawRate: string) {
  return {
    measureID: `${measureType}-${attachPrefix}`,
    territory,
    domain: measureType === "TVA" ? "FISCALITES" : "OCTROIMER",
    measureType,
    attachPrefix,
    cana: null,
    rawRate,
    legalBase: `${measureType}/2022`,
    startDate: "2022-01-01",
    crawledAt: "2026-09-01",
  }
}

function duty(attachPrefix: string, rawRate: string, overrides: object = {}) {
  return {
    ...rate("103", "", attachPrefix, rawRate),
    domain: "DROITS",
    country: "1011",
    ...overrides,
  }
}

async function seed() {
  await seedTaxRules()
  const [tax] = await db.insert(taxes).values({ tva: "8", om: "8", omr: "8" }).returning()
  const [category] = await db
    .insert(categories)
    .values({ categoryName: "Informatique", taxID: tax.taxID })
    .returning()
  await db.insert(origins).values([
    { originName: "FRANCE", isEU: true },
    { originName: "CHINE", isEU: false },
  ])
  await db.insert(territories).values([{ territoryName: "REUNION" }, { territoryName: "GUYANE" }])

  const categoryID = category.categoryID
  await db.insert(products).values([
    { categoryID, productName: "SMARTPHONE", nomenclatureCode: "8517130000" },
    { categoryID, productName: "CASQUE AUDIO", nomenclatureCode: "8518300090" },
    { categoryID, productName: "SANS TAUX", nomenclatureCode: "8519000000" },
    { categoryID, productName: "SANS CODE" },
    { categoryID, productName: "RETIRÉ", nomenclatureCode: "8517130000", available: false },
  ])

  const line = (code: string, type: number, description: string) => ({
    code,
    type,
    description,
    alinea: 0,
    chapter: 96,
    validAt: "2026-01-01",
  })
  await db
    .insert(customsNomenclatures)
    .values([
      line("9615000000", 0, "Peignes à coiffer"),
      line("9615110000", 1, "en plastique"),
      line("9615190000", 1, "autres"),
      line("9617000000", 0, "Bouteilles isolantes"),
      line("9617100000", 1, "en verre"),
      line("9617900000", 1, "autres"),
    ])

  await db.insert(customsDutyRates).values([
    rate("OEA", "REUNI", "8517130000", "4 %"),
    rate("ORA", "REUNI", "8517130000", "2.5 %"),
    rate("OEA", "GUYAN", "8517130000", "17 %"),
    rate("ORA", "GUYAN", "8517130000", "3 %"),
    rate("OEA", "REUNI", "8518300090", "10.5 %"),
    rate("ORA", "REUNI", "8518300090", "2.5 %"),
    rate("OEA", "REUNI", "9615110000", "7 %"),
    rate("OEA", "REUNI", "9615190000", "7 %"),
    rate("OEA", "REUNI", "9617100000", "10 %"),
    rate("OEA", "REUNI", "9617900000", "20 %"),
    rate("ORA", "REUNI", "96", "2.5 %"),
    rate("TVA", "MGPRE", "", "8.5 %"),
    rate("TVA", "GUYAN", "", "NAPPL"),
    duty("85171300", "2 %"),
    // Reduced rates need a proof of origin: never used
    duty("8517130000", "0 %", { measureID: "142-CN", measureType: "142", country: "CN" }),
    duty("8518300090", "10 %"),
    duty("9615", "2.7 %"),
  ])
}

type Item = { name?: string; nomenclatureCode?: string; price: number }

/** A purchase shipped from France to Réunion with Colissimo, free delivery, unless overridden. */
function estimate(client: ApiClient, items: Item | Item[], overrides: object = {}) {
  return client
    .post("/v1/public/simulator/estimate")
    .header("X-Api-Key", "test-api-key")
    .json({
      items: [items].flat(),
      deliveryPrice: 0,
      origin: "FRANCE",
      territory: "REUNION",
      isGift: false,
      carrier: "COLISSIMO",
      ...overrides,
    })
}

const smartphone = (price: number) => ({ name: "SMARTPHONE", price })
const COLISSIMO = { status: "included", amount: 5, onDelivery: 7.5 }

// Expected amounts are worked out by hand from docs/TAX_RULES.md
test.group("Tax estimate", (group) => {
  group.each.setup(async () => {
    await truncateDatabase()
    await seed()
  })

  test("owes nothing up to 22 € of goods, delivery left out", async ({ client }) => {
    const response = await estimate(client, smartphone(22), { deliveryPrice: 5 })

    response.assertStatus(200)
    response.assertBodyContains({
      goodsValue: 22,
      customsValue: 27,
      exemption: { threshold: 22, applies: true },
      taxes: { om: 0, omr: 0, tva: 0 },
      customsDuties: { status: "none" },
      carrierFee: { status: "none" },
      amountDue: 0,
    })
  })

  test("taxes goods and delivery in full above the threshold", async ({ client }) => {
    const response = await estimate(client, smartphone(22.01), { deliveryPrice: 5 })

    // On 27.01 €: OM 1.08, OMR 0.68, TVA 2.30
    response.assertBodyContains({
      exemption: { threshold: 22, applies: false },
      taxes: { om: 1, omr: 1, tva: 2 },
      carrierFee: COLISSIMO,
      amountDue: 9,
    })
  })

  test("adds up prices without rounding noise at the threshold", async ({ client }) => {
    // Their floating point sum is 22.000000000000004
    const response = await estimate(client, [smartphone(3.6), smartphone(14.8), smartphone(3.6)])

    response.assertBodyContains({ goodsValue: 22, exemption: { applies: true } })
  })

  test("exempts an EU gift up to 400 €", async ({ client }) => {
    const within = await estimate(client, smartphone(400), { isGift: true })
    within.assertBodyContains({ exemption: { threshold: 400, applies: true }, amountDue: 0 })

    const above = await estimate(client, smartphone(400.01), { isGift: true })
    above.assertBodyContains({ taxes: { om: 16, omr: 10, tva: 34 }, amountDue: 65 })
  })

  test("exempts a non-EU gift up to 45 €, customs duties included", async ({ client }) => {
    const gift = { isGift: true, origin: "CHINE" }

    const within = await estimate(client, smartphone(45), gift)
    within.assertBodyContains({
      exemption: { threshold: 45, applies: true },
      customsDuties: { status: "none" },
      carrierFee: { status: "none" },
      amountDue: 0,
    })

    // On 45.01 €: OM 1.80, OMR 1.13, TVA 3.83
    const above = await estimate(client, smartphone(45.01), gift)
    above.assertBodyContains({
      taxes: { om: 2, omr: 1, tva: 4 },
      customsDuties: { status: "not_included", flatAmount: null },
      carrierFee: COLISSIMO,
      amountDue: 12,
    })
  })

  test("warns about duties and fees on a small non-EU purchase", async ({ client }) => {
    const response = await estimate(client, smartphone(15), { origin: "CHINE" })

    response.assertBodyContains({
      exemption: { threshold: 22, applies: true },
      customsDuties: { status: "not_included", flatAmount: 3 },
      carrierFee: { status: "unknown" },
      amountDue: 0,
    })
  })

  test("counts the flat duty once per category, out of the total", async ({ client }) => {
    const items = [smartphone(50), smartphone(50), { name: "CASQUE AUDIO", price: 50 }]
    const response = await estimate(client, items, { origin: "CHINE", deliveryPrice: 20 })

    // Exactly 150 € of goods: delivery does not count
    response.assertBodyContains({
      customsDuties: { status: "not_included", flatAmount: 6 },
      taxes: { om: 10, omr: 4, tva: 14 },
      amountDue: 10 + 4 + 14 + 5,
    })
  })

  test("adds the normal duty above 150 €, and VAT on it", async ({ client }) => {
    const items = [smartphone(500), { name: "CASQUE AUDIO", price: 500 }]
    const response = await estimate(client, items, { origin: "CHINE", deliveryPrice: 100 })

    // Bases of 550 each: duties 11 + 55, OM 22 + 57.75, OMR 27.5, TVA 8.5 % of 1166
    response.assertBodyContains({
      customsDuties: { status: "included", amount: 66 },
      taxes: { om: 80, omr: 28, tva: 99 },
      amountDue: 66 + 80 + 28 + 99 + 5,
    })
  })

  test("applies the normal duty from 150.01 €", async ({ client }) => {
    const response = await estimate(client, smartphone(150.01), { origin: "CHINE" })
    response.assertBodyContains({ customsDuties: { status: "included", amount: 3 } })
  })

  test("adds duties without VAT in Guyane", async ({ client }) => {
    const response = await estimate(client, smartphone(500), {
      origin: "CHINE",
      territory: "GUYANE",
    })
    response.assertBodyContains({
      customsDuties: { status: "included", amount: 10 },
      taxes: { om: 85, omr: 15, tva: 0 },
      amountDue: 115,
    })
  })

  test("leaves out duties that are not a plain rate", async ({ client, assert }) => {
    const purchase = async (item: Item) =>
      (await estimate(client, item, { origin: "CHINE" })).body().customsDuties
    const unknown = { status: "not_included", flatAmount: null }

    // Without code, on an official line, by composition, then under an anti-dumping duty
    assert.deepEqual(await purchase({ name: "SANS CODE", price: 500 }), unknown)
    assert.deepEqual(await purchase({ nomenclatureCode: "9615110000", price: 500 }), unknown)

    await db
      .update(customsDutyRates)
      .set({ rawRate: "8.30 % + EA MAX 18.70 % +ADSZ" })
      .where(eq(customsDutyRates.measureID, "103-8518300090"))
    assert.deepEqual(await purchase({ name: "CASQUE AUDIO", price: 500 }), unknown)

    await db
      .insert(customsDutyRates)
      .values(duty("8517", "25 %", { measureID: "552-CN", measureType: "552", country: "CN" }))
    assert.deepEqual(await purchase(smartphone(500)), unknown)
  })

  test("bases the Chronopost fee on goods and delivery", async ({ client, assert }) => {
    const fee = async (price: number, deliveryPrice: number, overrides: object = {}) => {
      const response = await estimate(client, smartphone(price), {
        deliveryPrice,
        carrier: "CHRONOPOST",
        ...overrides,
      })
      return response.body().carrierFee
    }

    const included = (amount: number) => ({ status: "included", amount, onDelivery: null })
    assert.deepEqual(await fee(94, 5), included(10))
    assert.deepEqual(await fee(95, 6), included(21))
    assert.deepEqual(await fee(999, 0), included(21))
    assert.deepEqual(await fee(999, 1), included(29))
    // The sender being an individual changes nothing
    assert.deepEqual(await fee(94, 5, { isGift: true, origin: "CHINE" }), included(10))
  })

  test("leaves the fee unknown without a carrier", async ({ client }) => {
    const response = await estimate(client, smartphone(100), { carrier: undefined })

    response.assertBodyContains({ carrierFee: { status: "unknown" }, amountDue: 4 + 3 + 9 })
  })

  test("leaves the fee unknown when the carrier is not offered or sets none", async ({
    client,
    assert,
  }) => {
    const feeOf = async (carrier: string) => {
      const response = await estimate(client, smartphone(100), { carrier })
      response.assertStatus(200)
      return response.body().carrierFee
    }

    await db.insert(transporters).values({ transporterName: "SANS RÈGLES" })
    await db
      .update(transporters)
      .set({ available: false })
      .where(eq(transporters.transporterName, "CHRONOPOST"))

    for (const carrier of ["INCONNU", "SANS RÈGLES", "CHRONOPOST"]) {
      assert.deepEqual(await feeOf(carrier), { status: "unknown" })
    }
  })

  test("follows the thresholds and fees changed in the dashboard", async ({ client }) => {
    const set = (key: "purchaseExemption" | "lowValueLimit" | "lowValueDuty", amount: number) =>
      db.update(taxSettings).set({ amount }).where(eq(taxSettings.key, key))
    await set("purchaseExemption", 50)
    await set("lowValueLimit", 60)
    await set("lowValueDuty", 4)
    await db
      .update(transporterFlowNodes)
      .set({ nodeData: { fee: 6 } })
      .where(sql`${transporterFlowNodes.nodeData} ->> 'onDeliveryFee' = '7.5'`)

    const within = await estimate(client, smartphone(50))
    within.assertBodyContains({ exemption: { threshold: 50, applies: true }, amountDue: 0 })

    const flat = await estimate(client, smartphone(60), { origin: "CHINE" })
    flat.assertBodyContains({ customsDuties: { status: "not_included", flatAmount: 4 } })

    const above = await estimate(client, smartphone(100), { origin: "CHINE" })
    above.assertBodyContains({
      customsDuties: { status: "included", amount: 2 },
      carrierFee: { status: "included", amount: 6, onDelivery: null },
    })
  })

  test("refuses to guess a missing threshold", async ({ client }) => {
    await db.delete(taxSettings).where(eq(taxSettings.key, "euGiftExemption"))

    const response = await estimate(client, smartphone(100))

    response.assertStatus(500)
    response.assertTextIncludes("euGiftExemption")
  })

  test("charges no VAT in Guyane", async ({ client }) => {
    const response = await estimate(client, smartphone(100), { territory: "GUYANE" })

    response.assertBodyContains({
      taxes: { om: 17, omr: 3, tva: 0 },
      carrierFee: { status: "included", amount: 5, onDelivery: 7 },
      amountDue: 25,
    })
  })

  test("taxes each item at its own rates, delivery being spread", async ({ client }) => {
    const response = await estimate(
      client,
      [smartphone(200), { name: "casque audio", price: 200 }],
      { deliveryPrice: 40 },
    )

    // Bases of 220 each: OM 8.8 + 23.1, OMR 5.5 + 5.5, TVA 37.4
    response.assertBodyContains({ taxes: { om: 32, omr: 11, tva: 37 }, amountDue: 85 })
  })

  test("details the code, rates, legal basis and crawl date", async ({ client, assert }) => {
    const response = await estimate(client, smartphone(100))

    assert.deepEqual(response.body().items, [
      {
        label: "SMARTPHONE",
        price: 100,
        nomenclatureCode: "8517130000",
        dutyRate: 2,
        rateSource: "rita",
        rates: { tva: 8.5, om: 4, omr: 2.5 },
        legalBasis: { tva: "TVA/2022", om: "OEA/2022", omr: "ORA/2022" },
        collectedOn: "2026-09-01",
      },
    ])
  })

  test("flags the default rates of a product without code", async ({ client }) => {
    const response = await estimate(client, { name: "SANS CODE", price: 100 })

    response.assertBodyContains({
      items: [{ nomenclatureCode: null, rateSource: "default", rates: { om: 8, omr: 8, tva: 8 } }],
      amountDue: 29,
    })
  })

  test("gives no total when a coded product has no rates", async ({ client, assert }) => {
    const response = await estimate(client, [smartphone(100), { name: "SANS TAUX", price: 100 }])

    response.assertStatus(200)
    assert.equal(response.body().items[1].rateSource, "unavailable")
    assert.isNull(response.body().taxes)
    assert.isNull(response.body().amountDue)
  })

  test("taxes an official line through the codes below it", async ({ client }) => {
    const response = await estimate(client, { nomenclatureCode: "9615000000", price: 100 })

    response.assertBodyContains({
      items: [
        {
          label: "Peignes à coiffer",
          nomenclatureCode: "9615000000",
          rates: { om: 7, omr: 2.5, tva: 8.5 },
        },
      ],
      taxes: { om: 7, omr: 3, tva: 9 },
    })
  })

  test("gives no total for an official line whose codes differ", async ({ client, assert }) => {
    const response = await estimate(client, { nomenclatureCode: "9617000000", price: 100 })

    assert.equal(response.body().items[0].rateSource, "unavailable")
    assert.isNull(response.body().amountDue)
  })

  test("prices a shared name from the same row as the simulators", async ({ client }) => {
    const [tax] = await db.select().from(taxes).limit(1)
    const [audio] = await db
      .insert(categories)
      .values({ categoryName: "Audio", taxID: tax.taxID })
      .returning()
    await db.insert(products).values({
      categoryID: audio.categoryID,
      productName: "SMARTPHONE",
      nomenclatureCode: "8518300090",
    })

    const response = await estimate(client, smartphone(100))

    // "Audio" comes before "Informatique"
    response.assertBodyContains({ items: [{ nomenclatureCode: "8518300090" }] })
  })

  test("prices nothing from a category code too short to be declared", async ({ client }) => {
    await db.update(categories).set({ nomenclatureCode: "8517" })

    const response = await estimate(client, { name: "SANS CODE", price: 100 })

    response.assertBodyContains({ items: [{ nomenclatureCode: null, rateSource: "default" }] })
  })

  test("rejects unknown and withdrawn items", async ({ client }) => {
    for (const item of [
      { name: "INCONNU", price: 30 },
      { name: "RETIRÉ", price: 30 },
      { nomenclatureCode: "1234567890", price: 30 },
    ]) {
      const response = await estimate(client, item)
      response.assertStatus(404)
    }
    const response = await estimate(client, { price: 30 })
    response.assertStatus(422)
  })
})
