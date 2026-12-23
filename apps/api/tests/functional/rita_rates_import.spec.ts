import { mkdtemp, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "@japa/runner"

import { db } from "#config/database"
import { customsDutyRates, ritaSyncRuns } from "#database/schema"
import { RitaRatesService, type ScrapedRate } from "#services/RitaRatesService"
import { truncateDatabase } from "#tests/helpers/database"

function scraped(measureID: string, attachPrefix: string, rate: number, crawledAt: string) {
  return {
    measureID,
    domain: "OCTROIMER",
    measureType: "OEA",
    attachPrefix,
    cana: "Z002",
    country: null,
    excludedCountries: null,
    rate,
    rawRate: `${rate} %`,
    taxCode: null,
    legalBase: null,
    startDate: "01/01/2022",
    endDate: null,
    territory: "REUNI",
    crawledAt,
  } satisfies ScrapedRate
}

function stored(measureID: string, attachPrefix: string) {
  return {
    measureID,
    territory: "REUNI",
    domain: "OCTROIMER",
    measureType: "OEA",
    attachPrefix,
    rawRate: "4 %",
    crawledAt: "2026-09-01",
  }
}

async function measureIDs() {
  const rows = await db.select({ id: customsDutyRates.measureID }).from(customsDutyRates)
  return rows.map((row) => row.id).sort()
}

test.group("RITA rates import", (group) => {
  let dir: string

  const batch = (name: string, codes: string[], rows: ScrapedRate[]) =>
    writeFile(join(dir, `batch_${name}.json`), JSON.stringify({ codes, rows }))

  group.each.setup(async () => {
    await truncateDatabase()
    dir = await mkdtemp(join(tmpdir(), "rita-rates-"))
    return () => rm(dir, { recursive: true, force: true })
  })

  test("prunes only what the crawl should have returned", async ({ assert }) => {
    await db
      .insert(customsDutyRates)
      .values([
        stored("replaced-exact", "8517130000"),
        stored("replaced-chapter", "85"),
        stored("other-chapter", "22"),
      ])
    await batch("8517130000", ["8517130000"], [scraped("new", "8517130000", 4, "2026-12-01")])

    const result = await new RitaRatesService(db, dir).import({ prune: true })

    assert.equal(result.pruned, 2)
    assert.deepEqual(await measureIDs(), ["new", "other-chapter"])
  })

  test("keeps the newest row whatever the file order", async ({ assert }) => {
    await batch("1", ["8517130000"], [scraped("m", "85", 6, "2026-12-01")])
    await batch("2", ["8517130000"], [scraped("m", "85", 4, "2026-09-01")])

    await new RitaRatesService(db, dir).import()

    const [row] = await db.select().from(customsDutyRates)
    assert.equal(Number(row.rate), 6)
  })

  test("writes nothing when a prune is refused", async ({ assert }) => {
    await batch("1", ["8517130000"], [scraped("a", "85", 6, "2026-12-01")])
    await batch("2", ["8517130000"], [scraped("b", "85", 4, "2026-09-01")])

    await assert.rejects(
      () => new RitaRatesService(db, dir).import({ prune: true }),
      /several crawl dates/,
    )
    assert.isEmpty(await measureIDs())
  })

  test("leaves the nomenclature sync history alone", async ({ assert }) => {
    await batch("1", ["8517130000"], [scraped("a", "85", 6, "2026-12-01")])

    await new RitaRatesService(db, dir).import()

    assert.isEmpty(await db.select().from(ritaSyncRuns))
  })
})
