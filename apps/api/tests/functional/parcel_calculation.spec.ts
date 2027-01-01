import { test } from "@japa/runner"
import { eq, inArray } from "drizzle-orm"

import { db } from "#config/database"
import {
  categories,
  origins,
  products,
  taxSettings,
  taxes,
  territories,
  transporters,
} from "#database/schema"
import { truncateDatabase } from "#tests/helpers/database"
import { seedTaxRules } from "#tests/helpers/tax_rules"

const API_KEY = "test-api-key"

async function seedCatalogue() {
  await seedTaxRules()
  const [tax] = await db.insert(taxes).values({ tva: "8.50", om: "2.00", omr: "1.50" }).returning()
  const [category] = await db
    .insert(categories)
    .values({ categoryName: "ELECTRONIQUE", taxID: tax.taxID })
    .returning()
  await db.insert(origins).values([
    { originName: "FRANCE", isEU: true },
    { originName: "GRÈCE", isEU: true },
    { originName: "CHINE", isEU: false },
  ])
  await db.insert(territories).values({ territoryName: "REUNION" })

  await db.insert(products).values([
    {
      productName: "ROUTEUR WIFI / BOX INTERNET",
      categoryID: category.categoryID,
    },
    {
      productName: "TÉLÉPHONE MOBILE SIMPLE (FEATURE PHONE)",
      categoryID: category.categoryID,
    },
  ])
}

type ParcelPayload = {
  customer: "Oui" | "Non"
  deliveryPrice: number
  origin?: string
  price: number
  productName?: string
  transporter: string
}

function parcelPayload({
  customer,
  deliveryPrice,
  origin = "FRANCE",
  price,
  productName = "ROUTEUR WIFI / BOX INTERNET",
  transporter,
}: ParcelPayload) {
  return {
    customer,
    deliveryPrice,
    origin,
    territory: "REUNION",
    transporter,
    products: [{ name: productName, price }],
  }
}

test.group("Parcel calculation", (group) => {
  group.each.setup(() => truncateDatabase())

  test("accepts catalogue names with spaces and punctuation", async ({ client, assert }) => {
    await seedCatalogue()

    const response = await client
      .post("/v1/public/simulator/parcel")
      .header("X-Api-Key", API_KEY)
      .json(
        parcelPayload({
          customer: "Non",
          deliveryPrice: 5,
          price: 35,
          productName: "routeur wifi / box internet",
          transporter: "COLISSIMO",
        }),
      )

    response.assertStatus(200)
    const body = response.body()
    assert.equal(body.products[0].name, "routeur wifi / box internet")
    assert.equal(body.dutyPrice, 40)
    assert.deepEqual(body.taxes, { applicable: "yes", om: 2, omr: 1.5, tva: 8.5 })
    assert.deepEqual(body.taxesInfo, { applicable: "yes", privateCustomer: false })
    assert.equal(body.carrierFee, 5)
    assert.equal(body.totalTaxes, 1 + 1 + 3 + 5)
  })

  test("accepts accented catalogue names", async ({ client }) => {
    await seedCatalogue()

    const response = await client
      .post("/v1/public/simulator/parcel")
      .header("X-Api-Key", API_KEY)
      .json(
        parcelPayload({
          customer: "Non",
          deliveryPrice: 5,
          price: 50,
          productName: "TÉLÉPHONE MOBILE SIMPLE (FEATURE PHONE)",
          transporter: "COLISSIMO",
        }),
      )

    response.assertStatus(200)
  })

  test("accepts a free delivery (deliveryPrice 0)", async ({ client, assert }) => {
    await seedCatalogue()

    const response = await client
      .post("/v1/public/simulator/parcel")
      .header("X-Api-Key", API_KEY)
      .json(
        parcelPayload({ customer: "Non", deliveryPrice: 0, price: 35, transporter: "COLISSIMO" }),
      )

    response.assertStatus(200)
    assert.equal(response.body().dutyPrice, 35)
  })

  test("returns 404 naming the unknown products", async ({ client, assert }) => {
    await seedCatalogue()

    const response = await client
      .post("/v1/public/simulator/parcel")
      .header("X-Api-Key", API_KEY)
      .json(
        parcelPayload({
          customer: "Non",
          deliveryPrice: 5,
          price: 35,
          productName: "PRODUIT ABSENT DU CATALOGUE",
          transporter: "COLISSIMO",
        }),
      )

    response.assertStatus(404)
    response.assertBodyContains({ error: { code: "NOT_FOUND" } })
    assert.include(response.body().error.message, "PRODUIT ABSENT DU CATALOGUE")
  })

  test("returns 404 when only some products are unknown", async ({ client, assert }) => {
    await seedCatalogue()

    const response = await client
      .post("/v1/public/simulator/parcel")
      .header("X-Api-Key", API_KEY)
      .json({
        ...parcelPayload({
          customer: "Non",
          deliveryPrice: 5,
          price: 35,
          transporter: "COLISSIMO",
        }),
        products: [
          { name: "ROUTEUR WIFI / BOX INTERNET", price: 35 },
          { name: "CÂBLE HDMI", price: 10 },
        ],
      })

    response.assertStatus(404)
    const message: string = response.body().error.message
    assert.include(message, "CÂBLE HDMI")
    assert.notInclude(message, "ROUTEUR WIFI")
  })

  test("charges the Colissimo fee only for EU origins", async ({ client, assert }) => {
    await seedCatalogue()

    const euResponse = await client
      .post("/v1/public/simulator/parcel")
      .header("X-Api-Key", API_KEY)
      .json(
        parcelPayload({ customer: "Non", deliveryPrice: 5, price: 35, transporter: "COLISSIMO" }),
      )
    euResponse.assertStatus(200)
    assert.equal(euResponse.body().carrierFee, 5)

    const nonEuResponse = await client
      .post("/v1/public/simulator/parcel")
      .header("X-Api-Key", API_KEY)
      .json(
        parcelPayload({
          customer: "Non",
          deliveryPrice: 5,
          origin: "CHINE",
          price: 35,
          transporter: "COLISSIMO",
        }),
      )
    nonEuResponse.assertStatus(200)
    assert.equal(nonEuResponse.body().carrierFee, 0)
  })

  test("charges the Colissimo fee for an accented or unaccented EU origin", async ({
    client,
    assert,
  }) => {
    await seedCatalogue()

    for (const origin of ["Grèce", "Grece"]) {
      const response = await client
        .post("/v1/public/simulator/parcel")
        .header("X-Api-Key", API_KEY)
        .json(
          parcelPayload({
            customer: "Non",
            deliveryPrice: 5,
            origin,
            price: 35,
            transporter: "COLISSIMO",
          }),
        )

      response.assertStatus(200)
      assert.equal(response.body().carrierFee, 5)
    }
  })

  test("treats an origin absent from the catalogue as non-EU", async ({ client, assert }) => {
    await seedCatalogue()

    const response = await client
      .post("/v1/public/simulator/parcel")
      .header("X-Api-Key", API_KEY)
      .json(
        parcelPayload({
          customer: "Oui",
          deliveryPrice: 5,
          origin: "ATLANTIDE",
          price: 41,
          transporter: "COLISSIMO",
        }),
      )

    response.assertStatus(200)
    assert.equal(response.body().carrierFee, 0)
    assert.equal(response.body().taxesInfo.applicable, "yes")
  })

  test("charges 10 € of Chronopost fee for a private customer under 100 €", async ({
    client,
    assert,
  }) => {
    await seedCatalogue()

    const response = await client
      .post("/v1/public/simulator/parcel")
      .header("X-Api-Key", API_KEY)
      .json(
        parcelPayload({ customer: "Non", deliveryPrice: 5, price: 35, transporter: "CHRONOPOST" }),
      )

    response.assertStatus(200)
    assert.equal(response.body().carrierFee, 10)
  })

  test("charges 21 € of Chronopost fee from 100 € to 1000 €", async ({ client, assert }) => {
    await seedCatalogue()

    const response = await client
      .post("/v1/public/simulator/parcel")
      .header("X-Api-Key", API_KEY)
      .json(
        parcelPayload({ customer: "Non", deliveryPrice: 5, price: 200, transporter: "CHRONOPOST" }),
      )

    response.assertStatus(200)
    assert.equal(response.body().carrierFee, 21)
  })

  test("charges 29 € of Chronopost fee from 1000 €", async ({ client, assert }) => {
    await seedCatalogue()

    const response = await client
      .post("/v1/public/simulator/parcel")
      .header("X-Api-Key", API_KEY)
      .json(
        parcelPayload({ customer: "Non", deliveryPrice: 5, price: 995, transporter: "CHRONOPOST" }),
      )

    response.assertStatus(200)
    assert.equal(response.body().carrierFee, 29)
  })

  test("charges 21 € of Chronopost fee between individuals under 100 €", async ({
    client,
    assert,
  }) => {
    await seedCatalogue()

    const response = await client
      .post("/v1/public/simulator/parcel")
      .header("X-Api-Key", API_KEY)
      .json(
        parcelPayload({ customer: "Oui", deliveryPrice: 5, price: 35, transporter: "CHRONOPOST" }),
      )

    response.assertStatus(200)
    assert.equal(response.body().carrierFee, 21)
  })

  test("follows the catalogue EU flag over the country name", async ({ client, assert }) => {
    await seedCatalogue()
    await db.update(origins).set({ isEU: true }).where(eq(origins.originName, "CHINE"))
    await db.update(origins).set({ isEU: false }).where(eq(origins.originName, "FRANCE"))

    const simulate = async (origin: string, customer: "Oui" | "Non", price: number) => {
      const response = await client
        .post("/v1/public/simulator/parcel")
        .header("X-Api-Key", API_KEY)
        .json(
          parcelPayload({ customer, deliveryPrice: 5, origin, price, transporter: "COLISSIMO" }),
        )
      response.assertStatus(200)
      return response.body()
    }

    assert.equal((await simulate("CHINE", "Non", 35)).carrierFee, 5)
    assert.equal((await simulate("FRANCE", "Non", 35)).carrierFee, 0)
    assert.equal((await simulate("CHINE", "Oui", 100)).taxesInfo.applicable, "no")
    assert.equal((await simulate("FRANCE", "Oui", 100)).taxesInfo.applicable, "yes")
  })

  const franchiseCases = [
    { sender: "an EU individual", customer: "Oui", origin: "FRANCE", threshold: 400 },
    { sender: "an accented EU individual", customer: "Oui", origin: "GRÈCE", threshold: 400 },
    { sender: "an unaccented EU individual", customer: "Oui", origin: "Grece", threshold: 400 },
    { sender: "a non-EU individual", customer: "Oui", origin: "CHINE", threshold: 45 },
    { sender: "an EU business", customer: "Non", origin: "FRANCE", threshold: 22 },
    { sender: "a non-EU business", customer: "Non", origin: "CHINE", threshold: 22 },
  ] as const

  for (const { sender, customer, origin, threshold } of franchiseCases) {
    test(`taxes a parcel from ${sender} only above ${threshold} €`, async ({ client, assert }) => {
      await seedCatalogue()

      const applicability = async (price: number) => {
        const response = await client
          .post("/v1/public/simulator/parcel")
          .header("X-Api-Key", API_KEY)
          .json(
            parcelPayload({ customer, deliveryPrice: 5, origin, price, transporter: "COLISSIMO" }),
          )
        response.assertStatus(200)
        return response.body().taxesInfo
      }

      const privateCustomer = customer === "Oui"
      assert.deepEqual(await applicability(threshold - 5), { applicable: "no", privateCustomer })
      assert.deepEqual(await applicability(threshold - 4), { applicable: "yes", privateCustomer })
    })
  }

  test("taxes a name shared by several products at its first category's rates", async ({
    client,
    assert,
  }) => {
    await seedCatalogue()
    const [tax] = await db
      .insert(taxes)
      .values({ tva: "20.00", om: "20.00", omr: "20.00" })
      .returning()
    const [category] = await db
      .insert(categories)
      .values({ categoryName: "ALIMENTATION", taxID: tax.taxID })
      .returning()
    await db.insert(products).values({
      productName: "ROUTEUR WIFI / BOX INTERNET",
      categoryID: category.categoryID,
    })

    const response = await client
      .post("/v1/public/simulator/parcel")
      .header("X-Api-Key", API_KEY)
      .json(
        parcelPayload({ customer: "Non", deliveryPrice: 0, price: 100, transporter: "COLISSIMO" }),
      )

    response.assertStatus(200)
    assert.deepEqual(response.body().amounts, { om: 20, omr: 20, tva: 20 })
  })

  test("answers a product lookup with the same row as the simulator for a shared name", async ({
    client,
    assert,
  }) => {
    await seedCatalogue()
    const [tax] = await db
      .insert(taxes)
      .values({ tva: "20.00", om: "20.00", omr: "20.00" })
      .returning()
    const [category] = await db
      .insert(categories)
      .values({ categoryName: "ALIMENTATION", taxID: tax.taxID })
      .returning()
    await db.insert(products).values({
      productName: "ROUTEUR WIFI / BOX INTERNET",
      categoryID: category.categoryID,
    })

    const response = await client
      .post("/v1/public/products/taxes")
      .header("X-Api-Key", API_KEY)
      .json({ product: "ROUTEUR WIFI / BOX INTERNET", origin: "FRANCE", territory: "REUNION" })

    response.assertStatus(200)
    assert.containsSubset(response.body().taxes, { om: 20, omr: 20, tva: 20 })
  })

  test("applies the gift exemption saved in the database", async ({ client, assert }) => {
    await seedCatalogue()
    await db.update(taxSettings).set({ amount: 100 }).where(eq(taxSettings.key, "euGiftExemption"))

    const response = await client
      .post("/v1/public/simulator/parcel")
      .header("X-Api-Key", API_KEY)
      .json(
        parcelPayload({ customer: "Oui", deliveryPrice: 5, price: 96, transporter: "COLISSIMO" }),
      )

    response.assertStatus(200)
    assert.equal(response.body().taxesInfo.applicable, "yes")
  })

  test("does not need the amounts it never reads", async ({ client }) => {
    await seedCatalogue()
    await db.delete(taxSettings).where(inArray(taxSettings.key, ["lowValueLimit", "lowValueDuty"]))

    const response = await client
      .post("/v1/public/simulator/parcel")
      .header("X-Api-Key", API_KEY)
      .json(
        parcelPayload({ customer: "Non", deliveryPrice: 5, price: 35, transporter: "COLISSIMO" }),
      )

    response.assertStatus(200)
  })

  test("fails rather than guessing a missing amount", async ({ client }) => {
    await seedCatalogue()
    await db.delete(taxSettings).where(eq(taxSettings.key, "purchaseExemption"))

    const response = await client
      .post("/v1/public/simulator/parcel")
      .header("X-Api-Key", API_KEY)
      .json(
        parcelPayload({ customer: "Non", deliveryPrice: 5, price: 35, transporter: "COLISSIMO" }),
      )

    response.assertStatus(500)
  })

  test("refuses to guess the fee of a carrier that is not offered", async ({ client }) => {
    await seedCatalogue()
    await db.update(transporters).set({ available: false })

    const response = await client
      .post("/v1/public/simulator/parcel")
      .header("X-Api-Key", API_KEY)
      .json(
        parcelPayload({ customer: "Non", deliveryPrice: 5, price: 35, transporter: "COLISSIMO" }),
      )

    response.assertStatus(404)
    response.assertBodyContains({ error: { code: "CARRIER_FEE_UNAVAILABLE" } })
    response.assertTextIncludes("COLISSIMO")
  })

  test("reports a business Chronopost parcel as possibly taxed", async ({ client, assert }) => {
    await seedCatalogue()

    const response = await client
      .post("/v1/public/simulator/parcel")
      .header("X-Api-Key", API_KEY)
      .json(
        parcelPayload({ customer: "Non", deliveryPrice: 5, price: 35, transporter: "CHRONOPOST" }),
      )

    response.assertStatus(200)
    assert.equal(response.body().taxesInfo.applicable, "maybe")
  })
})
