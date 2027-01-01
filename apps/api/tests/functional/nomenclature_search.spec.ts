import type { ApiClient } from "@japa/api-client"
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
import { NomenclatureSearchService } from "#services/NomenclatureSearchService"
import { truncateDatabase } from "#tests/helpers/database"

type Line = [code: string, parentCode: string | null, alinea: number, type: number, text: string]

const LINES: Line[] = [
  ["9600000000", null, 0, 0, "Ouvrages divers"],
  ["9603000000", "9600000000", 0, 0, "Balais et brosses, à l'exclusion des peignes"],
  ["9603290000", "9603000000", 1, 0, "autres"],
  ["9603293000", "9603290000", 2, 1, "Brosses à cheveux"],
  ["9615000000", "9600000000", 0, 0, "Peignes à coiffer du n$o 9615"],
  ["9615110000", "9615000000", 1, 1, "en plastique"],
  ["9615190000", "9615000000", 1, 1, "autres"],
  ["9617000000", "9600000000", 0, 0, "Bouteilles isolantes"],
  ["9617100000", "9617000000", 1, 1, "Bouteilles isolantes en verre"],
  ["9617900000", "9617000000", 1, 1, "autres"],
  // Listed without its parent, so "de verre" says nothing on its own
  ["9618009000", "9600000000", 2, 1, "mannequins de verre"],
]

/** OM rate of each declarable code: the bottles differ, the combs do not. */
const OM: Record<string, string> = {
  "9603293000": "4 %",
  "9615110000": "7 %",
  "9615190000": "7 %",
  "9617100000": "10 %",
  "9617900000": "20 %",
  "9618009000": "4 %",
}

async function seed() {
  await db.insert(origins).values({ originName: "FRANCE", isEU: true })
  await db.insert(territories).values({ territoryName: "REUNION" })
  const [tax] = await db.insert(taxes).values({ tva: "8", om: "8", omr: "8" }).returning()
  const [category] = await db
    .insert(categories)
    .values({ categoryName: "HYGIÈNE", taxID: tax.taxID })
    .returning()
  await db
    .insert(products)
    .values({ productName: "BROSSE À DENTS", categoryID: category.categoryID })
  await db.insert(customsNomenclatures).values(
    LINES.map(([code, parentCode, alinea, type, description]) => ({
      code,
      parentCode,
      alinea,
      type,
      description,
      chapter: 96,
      validAt: "2026-01-01",
    })),
  )
  const rate = (measureType: string, territory: string, attachPrefix: string, rawRate: string) => ({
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
      rate("TVA", "MGPRE", "96", "8.5 %"),
      rate("ORA", "REUNI", "96", "2.5 %"),
      ...Object.entries(OM).map(([code, om]) => rate("OEA", "REUNI", code, om)),
    ])
}

/** Adds lines, with an octroi de mer rate for those given one. */
async function addLines(lines: Line[], om: Record<string, string>) {
  await db.insert(customsNomenclatures).values(
    lines.map(([code, parentCode, alinea, type, description]) => ({
      code,
      parentCode,
      alinea,
      type,
      description,
      chapter: 96,
      validAt: "2026-01-01",
    })),
  )
  await db.insert(customsDutyRates).values(
    Object.entries(om).map(([code, rawRate]) => ({
      measureID: `OEA-${code}`,
      territory: "REUNI",
      domain: "OCTROIMER",
      measureType: "OEA",
      attachPrefix: code,
      rawRate,
      crawledAt: "2026-09-01",
    })),
  )
}

async function candidatesFor(client: ApiClient, name: string) {
  const response = await client
    .post("/v1/public/products/resolve")
    .header("X-Api-Key", "test-api-key")
    .json({ name, origin: "FRANCE", territory: "REUNION" })
  response.assertStatus(200)
  return response.body().candidates
}

/** The official lines alone, without the product index that comes before them. */
function officialLines(name: string) {
  return new NomenclatureSearchService(db).search(name, "REUNION")
}

test.group("Nomenclature fallback", (group) => {
  group.each.setup(async () => {
    await truncateDatabase()
    await seed()
  })

  test("offers the indexed product before a product that only shares a word", async ({
    assert,
    client,
  }) => {
    const candidates = await candidatesFor(client, "brosse à cheveux")

    assert.deepEqual(candidates[0], {
      source: "nomenclature",
      nomenclatureCode: "9603290000",
      label: "Brosse à cheveux",
      heading: "Balais et brosses, à l'exclusion des peignes",
      taxes: { tva: 8.5, om: 4, omr: 2.5 },
    })
    assert.equal(candidates.at(-1).label, "BROSSE À DENTS")
  })

  test("gives one choice per rate when an indexed product has several", async ({ assert }) => {
    const found = [{ prefix: "9617", name: "bouteille isotherme" }]
    const candidates = await new NomenclatureSearchService(db).offer(found, "REUNION")

    assert.deepEqual(
      candidates.map((c) => [c.source === "nomenclature" && c.heading, c.taxes?.om]),
      [
        ["Bouteilles isolantes en verre", 10],
        ["Autres", 20],
      ],
    )
  })

  test("says what a rate covers when the other lines have none", async ({ assert }) => {
    await db.delete(customsDutyRates).where(eq(customsDutyRates.attachPrefix, "9617900000"))

    const found = [{ prefix: "9617", name: "bouteille isotherme" }]
    const candidates = await new NomenclatureSearchService(db).offer(found, "REUNION")

    assert.deepEqual(
      candidates.map((c) => c.source === "nomenclature" && c.heading),
      ["Bouteilles isolantes en verre"],
    )
  })

  test("finds the official line of a product", async ({ assert }) => {
    const [line] = await officialLines("brosse à cheveux")

    assert.deepEqual(line, {
      source: "nomenclature",
      nomenclatureCode: "9603293000",
      label: "Brosses à cheveux",
      heading: "Balais et brosses, à l'exclusion des peignes",
      taxes: { tva: 8.5, om: 4, omr: 2.5 },
    })
  })

  test("skips a heading that excludes the product, and offers one whose codes share a rate", async ({
    assert,
  }) => {
    const candidates = await officialLines("peigne")

    assert.lengthOf(candidates, 1)
    assert.equal(candidates[0].label, "Peignes à coiffer du n° 9615")
    assert.equal(candidates[0].taxes?.om, 7)
  })

  test("narrows down to a line with a single rate when the heading has several", async ({
    assert,
    client,
  }) => {
    const candidates = await candidatesFor(client, "bouteille isolante")
    assert.deepEqual(
      candidates.map((c: { nomenclatureCode: string }) => c.nomenclatureCode),
      ["9617100000"],
    )
  })

  test("leaves the nomenclature out when a product holds every word", async ({
    assert,
    client,
  }) => {
    await db.update(products).set({ productName: "BROSSE À CHEVEUX EN BOIS" })

    const candidates = await candidatesFor(client, "brosse cheveux bois")

    assert.notInclude(
      candidates.map((c: { source: string }) => c.source),
      "nomenclature",
    )
  })

  test("does not offer a line whose codes have different rates", async ({ assert, client }) => {
    const candidates = await candidatesFor(client, "bouteilles")

    assert.notInclude(
      candidates.map((c: { nomenclatureCode: string }) => c.nomenclatureCode),
      "9617000000",
    )
  })

  test("never offers a line listed without its parent", async ({ assert }) => {
    assert.isEmpty(await officialLines("mannequin"))
  })

  test("offers a line that names a product under a label the import lost", async ({
    assert,
    client,
  }) => {
    await db.update(products).set({ productName: "PEIGNE" })
    await addLines(
      [["9603210000", "9603000000", 2, 1, "Brosses à dents, y compris les brosses à dentiers"]],
      { "9603210000": "7 %" },
    )

    const candidates = await candidatesFor(client, "brosses à dents")

    assert.equal(candidates[0].nomenclatureCode, "9603210000")
  })

  test("does not offer what a line excludes with an elided article", async ({ assert, client }) => {
    await addLines(
      [
        ["9621000000", "9600000000", 0, 1, "Microscopes autres qu'optiques; diffractographes"],
        ["9622000000", "9600000000", 0, 1, "Balais autres qu'à moteur, plumeaux"],
      ],
      { "9621000000": "7 %", "9622000000": "7 %" },
    )

    assert.isEmpty(await candidatesFor(client, "microscope optique"))
    assert.isNotEmpty(await candidatesFor(client, "plumeau"))
  })

  test("keeps apart the same wording under two headings", async ({ assert, client }) => {
    await addLines(
      [
        ["9623000000", "9600000000", 0, 0, "Parties de chaussures"],
        ["9623100000", "9623000000", 1, 1, "En matière plastique"],
        ["9624000000", "9600000000", 0, 0, "Coiffures de sécurité"],
        ["9624100000", "9624000000", 1, 1, "En matière plastique"],
      ],
      { "9623100000": "4 %", "9624100000": "4 %" },
    )

    const candidates = await candidatesFor(client, "plastique")

    assert.includeMembers(
      candidates.map((c: { heading: string }) => c.heading),
      ["Parties de chaussures", "Coiffures de sécurité"],
    )
  })

  test("does not require the preposition à", async ({ assert, client }) => {
    await addLines([["9625000000", "9600000000", 0, 1, "Chaussures de ski"]], {
      "9625000000": "4 %",
    })

    for (const query of ["chaussure à ski", "chaussure a ski"]) {
      const candidates = await candidatesFor(client, query)
      assert.equal(candidates[0]?.nomenclatureCode, "9625000000", query)
    }
  })

  test("looks past the lines it cannot offer", async ({ assert, client }) => {
    // Twenty better-ranked lines without rates
    const unpriced: Line[] = Array.from({ length: 20 }, (_, index) => [
      `96260${index + 10}000`,
      "9626000000",
      1,
      1,
      "Bonnets",
    ])
    await addLines(
      [
        ["9626000000", "9600000000", 0, 0, "Chapellerie"],
        ...unpriced,
        ["9626900000", "9626000000", 1, 1, "Bonnets tricotés pour enfants en bas âge"],
      ],
      { "9626900000": "4 %" },
    )

    const candidates = await candidatesFor(client, "bonnet")

    assert.equal(candidates[0]?.nomenclatureCode, "9626900000")
  })

  test("recognises a product searched in the plural", async ({ assert, client }) => {
    await db.update(products).set({ productName: "SAC À DOS" })
    await addLines([["9627000000", "9600000000", 0, 1, "Sacs à dos"]], { "9627000000": "4 %" })

    const response = await client
      .post("/v1/public/products/resolve")
      .header("X-Api-Key", "test-api-key")
      .json({ name: "sacs à dos", origin: "FRANCE", territory: "REUNION" })

    assert.equal(response.body().resolvedLabel, "SAC À DOS")
  })
})
