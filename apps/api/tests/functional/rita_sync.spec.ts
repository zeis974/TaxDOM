import { test } from "@japa/runner"
import { asc, inArray } from "drizzle-orm"

import { db } from "#config/database"
import { customsNomenclatures } from "#database/schema"
import { RitaSyncService } from "#services/RitaSyncService"
import { truncateDatabase } from "#tests/helpers/database"

function row(code: string, chapter: number) {
  return { code, chapter, description: code, alinea: 0, type: 1, validAt: "2026-01-01" }
}

test.group("RITA sync", (group) => {
  group.each.setup(() => truncateDatabase())

  test("removes the rows of the chapter that the XML no longer holds", async ({ assert }) => {
    // 901210000 is coffee (09012100 00) as imported before codes were read as strings
    await db.insert(customsNomenclatures).values([row("901210000", 9), row("9012100000", 90)])

    await new RitaSyncService(db).syncChapter(9)

    const codes = await db
      .select({ code: customsNomenclatures.code })
      .from(customsNomenclatures)
      .where(inArray(customsNomenclatures.code, ["901210000", "0901210000", "9012100000"]))
      .orderBy(asc(customsNomenclatures.code))

    assert.deepEqual(
      codes.map(({ code }) => code),
      ["0901210000", "9012100000"],
    )
  })
})
