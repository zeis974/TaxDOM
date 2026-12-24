import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { setTimeout } from "node:timers/promises"
import { test } from "@japa/runner"
import { eq } from "drizzle-orm"

import { db } from "#config/database"
import { ritaSyncRuns } from "#database/schema"
import { createAdminSession } from "#tests/helpers/auth"
import { truncateDatabase } from "#tests/helpers/database"

test.group("Nomenclature sync", (group) => {
  group.each.setup(() => truncateDatabase())

  test("ends in error, and can be retried, when no chapter could be read", async ({
    client,
    assert,
    cleanup,
  }) => {
    const emptyDirectory = mkdtempSync(join(tmpdir(), "rita-"))
    process.env.RITA_LOCAL_DATA_PATH = emptyDirectory
    cleanup(() => {
      delete process.env.RITA_LOCAL_DATA_PATH
      rmSync(emptyDirectory, { recursive: true })
    })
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
    assert.include(run.errorMessage, "Failed chapters: 1, 2")

    const second = await sync()
    second.assertStatus(200)
    await finishedRun(second.body().runId)
  })
})
