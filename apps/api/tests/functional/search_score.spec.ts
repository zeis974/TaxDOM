import { readFileSync } from "node:fs"
import app from "@adonisjs/core/services/app"
import { test } from "@japa/runner"

import { db } from "#config/database"
import { customsNomenclatures, taxes } from "#database/schema"
import { CatalogueCategoriesService } from "#services/CatalogueCategoriesService"
import { ResolveProductService } from "#services/ResolveProductService"
import { truncateDatabase } from "#tests/helpers/database"

const TARGET = 90

/** Rows of `docs/SEARCH_QUERIES.md`: `| 17 | jean | 6203, 6204 |`. */
function readSearches() {
  const doc = readFileSync(app.makePath("../../docs/SEARCH_QUERIES.md"), "utf-8")
  return [...doc.matchAll(/^\| \d+ \| (.+?) \| ([\d, ]+) \|$/gm)].map(([, query, headings]) => ({
    query,
    headings: headings.split(", "),
  }))
}

/** Loads the real catalogue, with just the nomenclature lines its codes need. */
async function seedRealCatalogue() {
  const service = new CatalogueCategoriesService(db)
  const entries = service.readSeed()
  const products = entries.flatMap((entry) => Object.entries(entry.products))
  const codes = new Set([
    ...entries.map((entry) => entry.nomenclatureCode),
    ...products.map(([, { code }]) => code),
  ])
  await db.insert(customsNomenclatures).values(
    [...codes].map((code) => ({
      code,
      description: code,
      alinea: 0,
      type: 1,
      chapter: Number(code.slice(0, 2)),
      validAt: "2026-01-01",
    })),
  )
  await db.insert(taxes).values({ tva: "8", om: "8", omr: "8" })
  await service.apply(entries)
  return new Map(products.map(([name, { code }]) => [name, code]))
}

test.group("Search score", (group) => {
  group.each.setup(() => truncateDatabase())

  test("asks when the word names products taxed differently: {query}")
    .with([
      { query: "cuisinière", codes: ["7321111000", "8516601000"] },
      { query: "barbecue", codes: ["7321190000", "8516607000"] },
      {
        query: "moto",
        codes: ["8711209200", "8711209800", "8711309000", "8711400000", "8711500000"],
      },
      { query: "maxi scooter", codes: ["8711201000", "8711309000", "8711400000"] },
      {
        query: "scooter",
        codes: ["8711100000", "8711201000", "8711309000", "8711400000", "8711609090"],
      },
      { query: "gourde", codes: ["9617000000", "7323930090", "3924100090"] },
      { query: "rasoir", codes: ["8510100000", "8212101000", "8212109000"] },
      { query: "gants", codes: ["6116930000", "4203299000"] },
      { query: "cadre", codes: ["4414900000", "8306300000", "3924900090"] },
    ])
    .run(async ({ assert }, { query, codes }) => {
      const catalogue = await seedRealCatalogue()

      const { product, candidates } = await new ResolveProductService().resolve(query)

      assert.isUndefined(product)
      assert.sameMembers(
        candidates.map((candidate) => catalogue.get(candidate.productName) ?? ""),
        codes,
      )
    })

  test("does not answer {$self}, only part of a longer name")
    .with(["vin", "lait", "pain", "porte", "chien", "faux ongles"])
    .run(async ({ assert }, query) => {
      await seedRealCatalogue()

      const { product } = await new ResolveProductService().resolve(query)

      assert.isUndefined(product)
    })

  test("prices {query} under its own tariff heading")
    .with([
      { query: "radio-réveil", heading: "8527" },
      { query: "cookeo", heading: "8516" },
    ])
    .run(async ({ assert }, { query, heading }) => {
      const catalogue = await seedRealCatalogue()

      const { product } = await new ResolveProductService().resolve(query)

      assert.equal(catalogue.get(product?.productName ?? "")?.slice(0, 4), heading)
    })

  test("answers the reference searches without a wrong answer", async ({ assert }) => {
    const searches = readSearches()
    assert.lengthOf(searches, 100)
    const codes = await seedRealCatalogue()
    const resolver = new ResolveProductService()

    const outcomes = { answered: 0, asked: 0, wrong: [] as string[], missed: [] as string[] }
    for (const { query, headings } of searches) {
      const { product, candidates } = await resolver.resolve(query)
      const isExpected = (name: string) => headings.includes(codes.get(name)?.slice(0, 4) ?? "")

      if (product && isExpected(product.productName)) outcomes.answered += 1
      else if (product) outcomes.wrong.push(`${query} → ${product.productName}`)
      else if (candidates.some((candidate) => isExpected(candidate.productName))) {
        outcomes.asked += 1
      } else outcomes.missed.push(query)
    }

    const score = outcomes.answered + outcomes.asked
    console.log(
      `Recherches réussies : ${score}/100 (${outcomes.answered} réponses, ${outcomes.asked} questions)`,
    )
    assert.isEmpty(outcomes.wrong)
    assert.isAtLeast(score, TARGET, `Sans résultat : ${outcomes.missed.join(", ")}`)
  }).timeout(30_000)
})
