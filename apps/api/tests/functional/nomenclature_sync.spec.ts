import { copyFileSync, mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { setTimeout } from "node:timers/promises"
import { test } from "@japa/runner"
import { and, eq } from "drizzle-orm"
import { v7 as uuidv7 } from "uuid"

import { db } from "#config/database"
import { ritaSyncRuns } from "#database/schema"
import { xmlPathForChapter } from "#services/RitaXmlParser"
import { createAdminSession } from "#tests/helpers/auth"
import { truncateDatabase } from "#tests/helpers/database"

test.group("Nomenclature sync", (group) => {
  group.each.setup(() => truncateDatabase())

  test("ends in error, and can be retried, when some chapters fail", async ({
    client,
    assert,
    cleanup,
  }) => {
    const directory = mkdtempSync(join(tmpdir(), "rita-"))
    const committedChapter = xmlPathForChapter(1)
    process.env.RITA_LOCAL_DATA_PATH = directory
    cleanup(() => {
      delete process.env.RITA_LOCAL_DATA_PATH
      rmSync(directory, { recursive: true })
    })
    copyFileSync(committedChapter, xmlPathForChapter(1))

    const cookie = await createAdminSession()
    const sync = () => client.post("/v1/admin/customs-nomenclatures/sync").header("cookie", cookie)
    const finishedRun = async (id: string) => {
      for (;;) {
        const run = await db.query.ritaSyncRuns.findFirst({ where: eq(ritaSyncRuns.id, id) })
        if (run?.finishedAt) return run
        await setTimeout(50)
      }
    }

    const first = await sync()
    first.assertStatus(200)
    const run = await finishedRun(first.body().runId)
    assert.equal(run.status, "error")
    assert.include(run.errorMessage, "Failed chapters: 2, 3")
    // Left on the run, the last chapter would hide a successful sync from the cooldown
    assert.isNull(run.chapter)
    assert.isAbove(run.rowsImported ?? 0, 0)

    const imported = await db.query.ritaSyncRuns.findFirst({
      where: and(eq(ritaSyncRuns.chapter, 1), eq(ritaSyncRuns.status, "ok")),
    })
    assert.exists(imported)

    const second = await sync()
    second.assertStatus(200)
    const retry = await finishedRun(second.body().runId)
    assert.include(retry.errorMessage, "Failed chapters")
  })

  test("cannot be started again within a day of a successful full sync", async ({ client }) => {
    await db.insert(ritaSyncRuns).values({
      id: uuidv7(),
      startedAt: new Date(),
      finishedAt: new Date(),
      status: "ok",
    })
    const cookie = await createAdminSession()

    const response = await client
      .post("/v1/admin/customs-nomenclatures/sync")
      .header("cookie", cookie)

    response.assertStatus(429)
  })
})
