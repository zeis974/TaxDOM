import { readFileSync } from "node:fs"
import { test } from "@japa/runner"

import { parseChapterXml, xmlPathForChapter } from "#services/RitaXmlParser"

test.group("RITA XML parser", () => {
  test("keeps the leading zero of codes in chapters 01 to 09", ({ assert }) => {
    const rows = parseChapterXml(xmlPathForChapter(9), 9)

    assert.isNotEmpty(rows)
    assert.isTrue(rows.every((row) => /^09\d{8}$/.test(row.code)))
    assert.equal(rows.find((row) => row.code === "0901000000")?.parentCode, "0900000000")
  })

  test("reads the levels, types and table date as before", ({ assert }) => {
    const rows = parseChapterXml(xmlPathForChapter(85), 85)

    assert.deepInclude(rows[0], { code: "8500000000", parentCode: null, alinea: 0, chapter: 85 })
    const xml = readFileSync(xmlPathForChapter(85), "utf-8")
    const [, year, month, day] = xml.match(/<date_table>(\d{4})(\d{2})(\d{2})</) ?? []
    assert.isTrue(rows.every((row) => row.validAt === `${year}-${month}-${day}`))
    assert.isTrue(rows.some((row) => row.type === 1))
  })
})
