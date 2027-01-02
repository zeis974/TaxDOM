import type { ApiClient } from "@japa/api-client"
import { test } from "@japa/runner"
import { eq, sql } from "drizzle-orm"

import { db } from "#config/database"
import {
  customsDutyRates,
  customsNomenclatures,
  origins,
  productSearchChoices,
  productSearches,
  territories,
} from "#database/schema"
import { createAdminSession } from "#tests/helpers/auth"
import { truncateDatabase } from "#tests/helpers/database"

/** A word no source of the index knows, and one it files under confectionery. */
const UNKNOWN = "Zorglubs"
const KNOWN = "chouchou"

const RATES: Record<string, string> = { "3926": "4 %", "6217": "7 %", "1704": "15.5 %" }

async function seed() {
  await db.insert(origins).values({ originName: "FRANCE", isEU: true })
  await db.insert(territories).values({ territoryName: "REUNION" })
  await db.insert(customsNomenclatures).values(
    Object.keys(RATES).flatMap((heading) => [
      {
        code: `${heading}000000`,
        type: 0,
        description: `Position ${heading}`,
        alinea: 0,
        chapter: Number(heading.slice(0, 2)),
        validAt: "2026-01-01",
      },
      {
        code: `${heading}900000`,
        type: 1,
        description: "autres",
        alinea: 1,
        chapter: Number(heading.slice(0, 2)),
        validAt: "2026-01-01",
      },
    ]),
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
      rate("TVA", "MGPRE", "", "8.5 %"),
      rate("ORA", "REUNI", "", "2.5 %"),
      ...Object.entries(RATES).map(([heading, om]) => rate("OEA", "REUNI", heading, om)),
    ])
}

async function search(client: ApiClient, name: string) {
  const response = await client
    .post("/v1/public/products/resolve")
    .header("X-Api-Key", "test-api-key")
    .json({ name, origin: "FRANCE", territory: "REUNION" })
  response.assertStatus(200)
  return response.body()
}

function choose(client: ApiClient, searchID: string, choice: string) {
  return client
    .post("/v1/public/products/choices")
    .header("X-Api-Key", "test-api-key")
    .json({ searchID, choice })
}

function decide(client: ApiClient, session: string, searchID: string, decision: object) {
  return client
    .patch(`/v1/admin/product-searches/${searchID}`)
    .header("Cookie", session)
    .json(decision)
}

async function list(client: ApiClient, session: string, query = "") {
  const response = await client.get(`/v1/admin/product-searches${query}`).header("Cookie", session)
  response.assertStatus(200)
  return response.body()
}

const codesOf = (candidates: { nomenclatureCode?: string }[]) =>
  candidates.map(({ nomenclatureCode }) => nomenclatureCode)

test.group("Product searches", (group) => {
  group.each.setup(async () => {
    await truncateDatabase()
    await seed()
  })

  test("counts the wordings of a search together, even without any answer", async ({
    client,
    assert,
  }) => {
    const { searchID, candidates } = await search(client, UNKNOWN)
    await search(client, "zorglub")

    assert.isEmpty(candidates)
    const rows = await db.select().from(productSearches)
    assert.lengthOf(rows, 1)
    assert.containsSubset(rows[0], { searchID, text: UNKNOWN, searchCount: 2, status: "pending" })
  })

  test("keeps no email address nor phone number", async ({ client, assert }) => {
    for (const text of [
      "colis de jean@example.com",
      "zorglub 06 92 12 34 56",
      "zorglub 06/92/12/34/56",
      "zorglub 06 - 92 - 12 - 34 - 56",
      "zorglub 06 / 92 / 12 / 34 / 56",
      "zorglub +262 (0)692 12 34 56",
    ]) {
      const { searchID } = await search(client, text)
      assert.isUndefined(searchID)
    }
    assert.equal(await db.$count(productSearches), 0)
    for (const text of ["zorglub 120 x 200 x 35 cm", "zorglub 120×200×35"]) {
      const { searchID } = await search(client, text)
      assert.exists(searchID)
    }
  })

  test("counts a choice, only among those offered", async ({ client, assert }) => {
    const { searchID, candidates } = await search(client, KNOWN)
    const [code] = codesOf(candidates)
    assert.exists(code)

    const chosen = await choose(client, searchID, code as string)
    chosen.assertStatus(204)
    const refused = await choose(client, searchID, "8703000000")
    refused.assertStatus(404)

    const clicked = await db
      .select()
      .from(productSearchChoices)
      .where(eq(productSearchChoices.clicks, 1))
    assert.deepEqual(
      clicked.map(({ choice }) => choice),
      [code],
    )
  })

  test("learns a confirmed name at once, and forgets it when the decision is undone", async ({
    client,
    assert,
  }) => {
    const session = await createAdminSession()
    const before = await search(client, KNOWN)
    assert.notDeepEqual(codesOf(before.candidates), ["6217000000"])

    const confirmed = await decide(client, session, before.searchID, {
      status: "validated",
      codes: ["6217000000"],
    })
    confirmed.assertStatus(200)
    const learned = await search(client, "Chouchous")
    assert.deepEqual(codesOf(learned.candidates), ["6217000000"])

    const undone = await decide(client, session, before.searchID, { status: "pending" })
    undone.assertStatus(200)
    const after = await search(client, KNOWN)
    assert.deepEqual(codesOf(after.candidates), codesOf(before.candidates))
  })

  test("offers every confirmed code, also for a close name", async ({ client, assert }) => {
    const session = await createAdminSession()
    const { searchID } = await search(client, UNKNOWN)
    await decide(client, session, searchID, { status: "validated", codes: ["3926", "6217"] })

    const { candidates } = await search(client, "zorglub rouge")

    assert.includeMembers(codesOf(candidates), ["3926000000", "6217000000"])
  })

  /** One line per rate under 3926, next to the 3926900000 of the seed. */
  async function addLines(codes: string[]) {
    await db.insert(customsNomenclatures).values(
      codes.map((code) => ({
        code,
        type: 1,
        description: `Ligne ${code}`,
        alinea: 1,
        chapter: 39,
        validAt: "2026-01-01",
      })),
    )
    await db.insert(customsDutyRates).values(
      codes.map((code, index) => ({
        measureID: `OEA-${code}`,
        territory: "REUNI",
        domain: "OCTROIMER",
        measureType: "OEA",
        attachPrefix: code.slice(0, 6),
        rawRate: `${index + 20} %`,
        crawledAt: "2026-09-01",
      })),
    )
  }

  test("offers no code that was not confirmed", async ({ client, assert }) => {
    await addLines(["3926100000", "3926300000"])
    const session = await createAdminSession()
    const { searchID } = await search(client, UNKNOWN)
    await decide(client, session, searchID, { status: "validated", codes: ["392610", "392690"] })

    const { candidates } = await search(client, UNKNOWN)

    assert.sameMembers(codesOf(candidates), ["3926100000", "3926900000"])
  })

  test("drops no confirmed code when one has many rates", async ({ client, assert }) => {
    await addLines(["10", "20", "30", "40", "50"].map((end) => `3926${end}0000`))
    const session = await createAdminSession()
    const { searchID } = await search(client, UNKNOWN)
    await decide(client, session, searchID, { status: "validated", codes: ["3926", "6217"] })

    const { candidates } = await search(client, UNKNOWN)

    assert.include(codesOf(candidates), "6217000000")
  })

  test("refuses a chapter, an unknown code and an empty decision", async ({ client }) => {
    const session = await createAdminSession()
    const { searchID } = await search(client, UNKNOWN)

    for (const codes of [["6200000000"], ["9999"], []]) {
      const response = await decide(client, session, searchID, { status: "validated", codes })
      response.assertStatus(400)
    }
  })

  test("lists the searches to decide apart from the others, most frequent first", async ({
    client,
    assert,
  }) => {
    const session = await createAdminSession()
    const once = await search(client, KNOWN)
    await search(client, UNKNOWN)
    const twice = await search(client, UNKNOWN)
    const ignored = await search(client, "blurp")
    await decide(client, session, ignored.searchID, { status: "ignored" })

    const pending = await list(client, session)
    const decided = await list(client, session, "?decided=true")

    const ids = (rows: { searchID: string }[]) => rows.map((row) => row.searchID)
    assert.deepEqual(ids(pending), [twice.searchID, once.searchID])
    assert.isEmpty(pending[0].suggestions)
    assert.include(
      pending[1].suggestions.map((s: { heading: string }) => s.heading),
      "Position 1704",
    )
    assert.deepEqual(ids(decided), [ignored.searchID])
  })

  test("lists the searches beyond the first page", async ({ client, assert }) => {
    const session = await createAdminSession()
    await db.insert(productSearches).values(
      Array.from({ length: 201 }, (_, index) => ({
        searchKey: `blurp ${index}`,
        text: `blurp ${index}`,
        searchCount: index + 2,
      })),
    )

    const first = await list(client, session)
    const second = await list(client, session, "?page=2")

    assert.lengthOf(first, 200)
    assert.deepEqual(
      second.map((row: { text: string }) => row.text),
      ["blurp 0"],
    )
  })

  test("forgets old searches made once, but no confirmed name", async ({ client, assert }) => {
    const session = await createAdminSession()
    const forgotten = await search(client, "blurp")
    const confirmed = await search(client, UNKNOWN)
    await decide(client, session, confirmed.searchID, { status: "validated", codes: ["3926"] })
    await db.update(productSearches).set({ lastSeenAt: sql`now() - interval '91 days'` })

    const recent = await search(client, KNOWN)

    const kept = await db.select({ id: productSearches.searchID }).from(productSearches)
    assert.sameMembers(
      kept.map(({ id }) => id),
      [confirmed.searchID, recent.searchID],
    )
    assert.notInclude(
      kept.map(({ id }) => id),
      forgotten.searchID,
    )
  })

  test("deletes a search with its choices", async ({ client, assert }) => {
    const session = await createAdminSession()
    const { searchID } = await search(client, KNOWN)

    const response = await client
      .delete(`/v1/admin/product-searches/${searchID}`)
      .header("Cookie", session)

    response.assertStatus(200)
    assert.equal(await db.$count(productSearches), 0)
    assert.equal(await db.$count(productSearchChoices), 0)
  })

  test("is closed without an administrator session", async ({ client }) => {
    const { searchID } = await search(client, UNKNOWN)

    const read = await client.get("/v1/admin/product-searches")
    read.assertStatus(401)
    const write = await client
      .patch(`/v1/admin/product-searches/${searchID}`)
      .json({ status: "ignored" })
    write.assertStatus(401)
  })
})
