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
import { ProductService } from "#services/ProductService"
import { truncateDatabase } from "#tests/helpers/database"

const ALIASES: Record<string, string[]> = {
  SMARTPHONE: ["iphone", "téléphone portable", "portable"],
  "ORDINATEUR PORTABLE": ["portable", "pc"],
  "CÂBLE USB": ["câble iphone"],
  JOUET: ["voiture télécommandée"],
}

const CATALOGUE: Record<string, string[]> = {
  Téléphonie: ["SMARTPHONE", "TÉLÉPHONE MOBILE SIMPLE"],
  Périphériques: ["SOURIS", "CLAVIER", "ÉCRAN / MONITEUR PC"],
  Impression: ["IMPRIMANTE (JET D'ENCRE / LASER)", "IMPRIMANTE 3D (PLASTIQUE/RÉSINE)"],
  Audio: ["CASQUE AUDIO (FILAIRE)", "ÉCOUTEURS SANS FIL (TWS/BLUETOOTH)"],
  Réseau: ["ROUTEUR WIFI / BOX INTERNET"],
  Boucherie: ["VIANDE DE BOEUF"],
  Ordinateurs: ["ORDINATEUR PORTABLE"],
  Jouets: ["JOUET"],
  Câbles: ["CÂBLE USB"],
}

async function seedCatalogue() {
  const [tax] = await db
    .insert(taxes)
    .values({ tva: "8.50", om: "4.00", omr: "2.50" })
    .returning({ taxID: taxes.taxID })
  await db.insert(origins).values({ originName: "FRANCE", isEU: true })
  await db.insert(territories).values({ territoryName: "REUNION" })

  for (const [categoryName, names] of Object.entries(CATALOGUE)) {
    const [category] = await db
      .insert(categories)
      .values({ categoryName, taxID: tax.taxID })
      .returning({ categoryID: categories.categoryID })
    await db.insert(products).values(
      names.map((productName) => ({
        productName,
        aliases: ALIASES[productName] ?? [],
        categoryID: category.categoryID,
      })),
    )
  }
}

async function addCategory(categoryName: string, names: string[], nomenclatureCode?: string) {
  const [tax] = await db.select({ taxID: taxes.taxID }).from(taxes).limit(1)
  const [category] = await db
    .insert(categories)
    .values({ categoryName, taxID: tax.taxID, nomenclatureCode })
    .returning({ categoryID: categories.categoryID })
  if (names.length > 0) {
    await db
      .insert(products)
      .values(names.map((productName) => ({ productName, categoryID: category.categoryID })))
  }
  return category.categoryID
}

function reunionRate(measureType: string, attachPrefix: string, rawRate: string) {
  return {
    measureID: `${measureType}-${attachPrefix}`,
    territory: measureType === "TVA" ? "MGPRE" : "REUNI",
    domain: "IMPORT",
    measureType,
    attachPrefix,
    rawRate,
    startDate: "2020-01-01",
    crawledAt: "2026-09-01",
  }
}

async function resolve(client: ApiClient, name: string) {
  const response = await client
    .post("/v1/public/products/resolve")
    .header("X-Api-Key", "test-api-key")
    .json({ name, origin: "FRANCE", territory: "REUNION" })
  response.assertStatus(200)
  return response.body()
}

test.group("Product search", (group) => {
  group.each.setup(async () => {
    await truncateDatabase()
    await seedCatalogue()
  })

  test("ranks the head of the phrase above its attributes", async ({ assert }) => {
    const hits = await new ProductService(db).searchByName("souris sans fil")
    assert.equal(hits[0].productName, "SOURIS")
  })

  test("never returns an unavailable product", async ({ assert }) => {
    await db.update(products).set({ available: false })
    assert.isEmpty(await new ProductService(db).searchByName("souris"))
  })

  test("answers '{query}' with {product}")
    .with([
      { query: "smartphone 128 go", product: "SMARTPHONE" },
      { query: "ecran", product: "ÉCRAN / MONITEUR PC" },
      { query: "claviers", product: "CLAVIER" },
      { query: "viande de bœuf", product: "VIANDE DE BOEUF" },
      { query: "imprimante 3d", product: "IMPRIMANTE 3D (PLASTIQUE/RÉSINE)" },
      { query: "iphone 15", product: "SMARTPHONE" },
      { query: "pc", product: "ORDINATEUR PORTABLE" },
    ])
    .run(async ({ assert, client }, { query, product }) => {
      assert.equal((await resolve(client, query)).resolvedLabel, product)
    })

  test("asks instead of guessing for '{query}'")
    .with([
      { query: "imprimante", category: "Impression" },
      { query: "smartfone", category: "Téléphonie" },
      { query: "télé", category: "Téléphonie" },
      { query: "casque moto", category: "Audio" },
      { query: "casquette", category: "Audio" },
      { query: "casque vr", category: "Audio" },
      { query: "casque tv", category: "Audio" },
      { query: "iphonne", category: "Téléphonie" },
      { query: "télécommande tv", category: "Jouets" },
      { query: "bœuf", category: "Boucherie" },
    ])
    .run(async ({ assert, client }, { query, category }) => {
      const body = await resolve(client, query)
      assert.notProperty(body, "taxes")
      assert.equal(body.candidates[0].categoryName, category)
    })

  test("ignores the articles of a query", async ({ assert, client }) => {
    const bare = await resolve(client, "souris sans fil")
    const withArticle = await resolve(client, "une souris sans fil")

    assert.equal(withArticle.candidates[0]?.categoryName, "Périphériques")
    assert.deepEqual(withArticle.candidates, bare.candidates)
  })

  test("tells apart names that only differ by their accents", async ({ assert, client }) => {
    await addCategory("Épicerie", ["PÂTES"])
    await addCategory("Charcuterie", ["PÂTÉS"])

    assert.equal((await resolve(client, "pâtes")).resolvedLabel, "PÂTES")
    assert.equal((await resolve(client, "pâtés")).resolvedLabel, "PÂTÉS")

    const unaccented = await resolve(client, "pates")
    assert.notProperty(unaccented, "taxes")
    assert.sameMembers(
      unaccented.candidates.map((c: { categoryName: string }) => c.categoryName),
      ["Épicerie", "Charcuterie"],
    )
  })

  test("asks between namesakes of different categories", async ({ assert, client }) => {
    await addCategory("Composants", ["CARTE GRAPHIQUE"])
    await addCategory("Papeterie", ["CARTE GRAPHIQUE"])

    const body = await resolve(client, "graphique")

    assert.notProperty(body, "taxes")
    assert.sameMembers(
      body.candidates.map((c: { categoryName: string }) => c.categoryName),
      ["Composants", "Papeterie"],
    )
  })

  test("offers the category of the best hit first", async ({ assert, client }) => {
    await addCategory("Mémoire", ["CARTE MÉMOIRE (MICROSD)"])
    await addCategory("Composants", ["CARTE GRAPHIQUE", "CARTE MÈRE"])

    const body = await resolve(client, "carte sd")

    assert.equal(body.candidates[0].categoryName, "Mémoire")
  })

  test("prices a candidate with the code of its matched product", async ({ assert, client }) => {
    const categoryID = await addCategory("Composants", [], "8473302000")
    await db
      .insert(products)
      .values({ productName: "PROCESSEUR (CPU)", categoryID, nomenclatureCode: "8542311900" })
    await db
      .insert(customsDutyRates)
      .values([
        reunionRate("OEA", "8473302000", "4 %"),
        reunionRate("ORA", "8473302000", "2 %"),
        reunionRate("OEA", "8542311900", "6.5 %"),
        reunionRate("ORA", "8542311900", "2.5 %"),
        reunionRate("TVA", "8", "8.5 %"),
      ])

    const body = await resolve(client, "processeur intel")

    assert.deepEqual(body.candidates[0].taxes, { om: 6.5, omr: 2.5, tva: 8.5 })
  })

  test("asks which product when several share an alias", async ({ assert, client }) => {
    const body = await resolve(client, "portable")

    assert.notProperty(body, "taxes")
    assert.sameMembers(
      body.candidates.map((c: { label: string }) => c.label),
      ["SMARTPHONE", "ORDINATEUR PORTABLE"],
    )
  })

  test("prefers a product's own name to the alias of another", async ({ assert, client }) => {
    await db
      .update(products)
      .set({ aliases: ["souris"] })
      .where(eq(products.productName, "CLAVIER"))

    assert.equal((await resolve(client, "souris")).resolvedLabel, "SOURIS")
  })

  test("offers the product named by the reference it ignored", async ({ assert, client }) => {
    await addCategory("Éclairage", ["AMPOULE", "AMPOULE LED E27"])

    const body = await resolve(client, "ampoule e27")

    assert.notProperty(body, "taxes")
    assert.includeMembers(
      body.candidates.map((c: { label: string }) => c.label),
      ["AMPOULE", "AMPOULE LED E27"],
    )
  })

  test("does not put together words of different labels", async ({ assert, client }) => {
    await addCategory("Image", ["TÉLÉVISEUR"])
    await db
      .update(products)
      .set({ aliases: ["télé", "support mural"] })
      .where(eq(products.productName, "TÉLÉVISEUR"))

    const body = await resolve(client, "support télé")

    assert.notProperty(body, "taxes")
  })

  test("reads '{query}' as '{label}'")
    .with([
      { query: "montre 40mm noire", label: "montre noire" },
      { query: "clé usb 3.0", label: "clé usb" },
      { query: "montre (128 go) noire", label: "montre noire" },
      { query: "montre noire, 40 mm.", label: "montre noire" },
      { query: "t-shirt 40", label: "t-shirt" },
    ])
    .run(async ({ assert }, { query, label }) => {
      await addCategory("Divers", ["ARTICLE"])
      await db
        .update(products)
        .set({ aliases: [label] })
        .where(eq(products.productName, "ARTICLE"))

      const [best] = await new ProductService(db).searchByName(query)

      assert.equal(best.productName, "ARTICLE")
      assert.isTrue(best.exact)
    })

  test("finds a product by the start of an alias", async ({ assert, client }) => {
    const response = await client
      .get("/v1/public/products/search")
      .header("X-Api-Key", "test-api-key")
      .qs({ name: "ipho" })

    response.assertStatus(200)
    assert.deepEqual(response.body().data[0], { name: "SMARTPHONE" })
  })

  test("recognises nothing in '{$self}'")
    .with(["robe", "machine à laver", "azerty qsdf", "%%"])
    .run(async ({ assert, client }, query) => {
      const body = await resolve(client, query)
      assert.notProperty(body, "taxes")
      assert.isEmpty(body.candidates)
    })
})
