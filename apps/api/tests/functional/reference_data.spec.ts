import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { gunzipSync } from "node:zlib"
import app from "@adonisjs/core/services/app"
import { test } from "@japa/runner"

import { db } from "#config/database"
import {
  categories,
  customsDutyRates,
  customsNomenclatures,
  origins,
  products,
  taxes,
  taxSettings,
  transporterFlowEdges,
  transporterFlowNodes,
  transporters,
} from "#database/schema"
import { ReferenceDataService } from "#services/ReferenceDataService"
import { truncateDatabase } from "#tests/helpers/database"

test.group("Reference data", (group) => {
  group.each.setup(() => truncateDatabase())

  test("the committed files fill an empty database, catalogue included", async ({ assert }) => {
    const filled = await new ReferenceDataService(db).seed()

    assert.isAbove(filled.customs_duty_rates ?? 0, 100_000)
    assert.equal(await db.$count(customsDutyRates), filled.customs_duty_rates)
    assert.equal(await db.$count(customsNomenclatures), filled.customs_nomenclatures)
    assert.isAbove(await db.$count(products), 0)
    assert.equal(await db.$count(products), filled.products)
  }).timeout(60_000)

  test("a table that already holds rows is left alone", async ({ assert }) => {
    await db.insert(origins).values({ originName: "PAYS MODIFIÉ", isEU: true })

    const filled = await new ReferenceDataService(db).seed()

    assert.isNull(filled.origins)
    assert.equal(await db.$count(origins), 1)
  }).timeout(60_000)

  test("the fee flows of missing carriers are left out", async ({ assert }) => {
    // As seeded before the fees existed: Colissimo alone
    await db.insert(transporters).values({
      transporterID: "019fe570-fba8-77e8-9603-31e2e8544cd2",
      transporterName: "COLISSIMO",
    })

    const filled = await new ReferenceDataService(db).seed()

    assert.isNull(filled.transporters)
    assert.equal(await db.$count(transporterFlowNodes), filled.transporter_flow_nodes)
    assert.equal(await db.$count(transporterFlowEdges), filled.transporter_flow_edges)
    assert.isAbove(await db.$count(transporterFlowNodes), 0)
  }).timeout(60_000)

  test("the missing tax settings are added to those already set", async ({ assert }) => {
    await db.insert(taxSettings).values({ key: "purchaseExemption", amount: 30 })

    const filled = await new ReferenceDataService(db).seed()

    assert.equal(filled.tax_settings, 4)
    const rows = await db.select().from(taxSettings)
    const amounts = Object.fromEntries(rows.map(({ key, amount }) => [key, amount]))
    assert.equal(rows.length, 5)
    assert.equal(amounts.purchaseExemption, 30)
  }).timeout(60_000)

  test("categories edited before any product are left alone", async ({ assert }) => {
    const [tax] = await db.insert(taxes).values({ tva: "1", om: "1", omr: "1" }).returning()
    await db
      .insert(categories)
      .values({ categoryName: "AUDIO", taxID: tax.taxID, nomenclatureCode: "0000000000" })

    const filled = await new ReferenceDataService(db).seed()

    assert.isNull(filled.products)
    const [audio] = await db.select().from(categories)
    assert.equal(audio.nomenclatureCode, "0000000000")
    assert.equal(await db.$count(categories), 1)
  }).timeout(60_000)

  test("a partial nomenclature skips the catalogue with a warning", async ({ assert }) => {
    await db.insert(customsNomenclatures).values({
      code: "8517130000",
      description: "Téléphones intelligents",
      alinea: 0,
      type: 1,
      chapter: 85,
      validAt: "2026-01-01",
    })
    const warnings: string[] = []

    const filled = await new ReferenceDataService(db).seed(undefined, (warning) =>
      warnings.push(warning),
    )

    assert.isNull(filled.products)
    assert.equal(await db.$count(products), 0)
    assert.lengthOf(warnings, 1)
    assert.include(warnings[0], "rita:sync")
    assert.include(warnings[0], "8471300000")
  }).timeout(60_000)

  test("the committed files survive an export and a reload", async ({ assert, cleanup }) => {
    const directory = mkdtempSync(join(tmpdir(), "reference-"))
    cleanup(() => rmSync(directory, { recursive: true }))
    const committed = app.makePath("database/seeds/reference")
    const seeded = await new ReferenceDataService(db).seed()

    const service = new ReferenceDataService(db, directory)
    await service.export()

    // The catalogue has its own file, which an export does not write
    for (const table of Object.keys(seeded).filter((name) => name !== "products")) {
      const file = `${table}.jsonl.gz`
      const exported = gunzipSync(readFileSync(join(directory, file)))
      // Not `deepEqual`: a failure would print more than 100,000 lines
      assert.isTrue(exported.equals(gunzipSync(readFileSync(join(committed, file)))), file)
    }

    await truncateDatabase()
    assert.deepEqual(await service.seed(), seeded)
  }).timeout(60_000)

  test("an export with an empty table writes nothing", async ({ assert, cleanup }) => {
    const directory = mkdtempSync(join(tmpdir(), "reference-"))
    cleanup(() => rmSync(directory, { recursive: true }))
    writeFileSync(join(directory, "origins.jsonl.gz"), "previous export")
    await db.insert(origins).values({ originName: "FRANCE", isEU: true })

    await assert.rejects(
      () => new ReferenceDataService(db, directory).export(),
      /territories, tax_settings, taxes, transporters, transporter_flow_nodes, transporter_flow_edges, customs_nomenclatures, customs_duty_rates/,
    )

    assert.deepEqual(readdirSync(directory), ["origins.jsonl.gz"])
    assert.equal(readFileSync(join(directory, "origins.jsonl.gz"), "utf8"), "previous export")
  })
})
