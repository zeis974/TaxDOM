import { readFileSync } from "node:fs"
import { gunzipSync } from "node:zlib"
import app from "@adonisjs/core/services/app"
import { test } from "@japa/runner"

import { db } from "#config/database"
import { type IndexEntry, tokenize } from "#lib/product_classifier"
import { CatalogueCategoriesService } from "#services/CatalogueCategoriesService"
import { ProductIndexService } from "#services/ProductIndexService"

const MIN_ENTRIES = 50_000
/**
 * Share of the catalogue the index must classify alone. Most of these everyday names are also in
 * the index, so this catches regressions: it does not measure names the index has never seen.
 */
const MIN_ACCURACY = 0.9

function readLines<T>(file: string): T[] {
  const content = gunzipSync(readFileSync(app.makePath("database/seeds", file))).toString()
  return content.split("\n").map((line) => JSON.parse(line))
}

test.group("Product index", () => {
  test("holds distinct names, each linked to existing codes", ({ assert }) => {
    const entries = readLines<IndexEntry>("product_index.jsonl.gz")
    const lines = readLines<{ code: string }>("reference/customs_nomenclatures.jsonl.gz")
    const codes = new Set(lines.map(({ code }) => code))

    assert.isAtLeast(entries.length, MIN_ENTRIES)
    assert.equal(new Set(entries.map(({ name }) => name.toLowerCase())).size, entries.length)
    assert.isEmpty(entries.filter(({ name }) => tokenize(name).length === 0))
    assert.isEmpty(entries.filter((e) => e.codes.some((code) => !codes.has(code.padEnd(10, "0")))))
  })

  test("classifies the catalogue from the index alone", async ({ assert }) => {
    const index = await new ProductIndexService(db).getClassifier()
    const products = new CatalogueCategoriesService(db)
      .readSeed()
      .flatMap((entry) => Object.entries(entry.products))

    const missed = products.filter(
      ([name, { code }]) => index.classify(name)[0]?.prefix.slice(0, 4) !== code.slice(0, 4),
    )
    const accuracy = 1 - missed.length / products.length
    console.log(`Catalogue classé par l'index seul : ${(accuracy * 100).toFixed(1)} %`)
    assert.isAtLeast(accuracy, MIN_ACCURACY, missed.map(([name]) => name).join(", "))
  })
})
