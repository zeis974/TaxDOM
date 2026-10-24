import { test } from "@japa/runner"

import { attachPrefixesOf, type RateRow, resolveTaxes } from "#services/RitaTaxRules"

const DATE = "2026-10-24"

function row(overrides: Partial<RateRow>): RateRow {
  return {
    measureType: "OEA",
    territory: "REUNI",
    attachPrefix: "85",
    cana: null,
    rawRate: "Conditions",
    legalBase: null,
    startDate: "2015-07-01",
    endDate: null,
    ...overrides,
  }
}

// Rows RITA returned for 8517130000 (smartphones), trimmed to what the rules read.
const SMARTPHONE_ROWS: RateRow[] = [
  row({ attachPrefix: "8517130000", cana: "Z002", rawRate: "4 %", legalBase: "LOI 2015.0762" }),
  row({ attachPrefix: "8517130000", cana: "Z771", rawRate: "Conditions" }),
  row({ measureType: "OEB", cana: "Z913" }),
  row({ measureType: "ORA", attachPrefix: "8517130000", cana: "Z002", rawRate: "2.5 %" }),
  row({ measureType: "OEA", territory: "GUYAN", attachPrefix: "85", rawRate: "Conditions" }),
  row({ measureType: "OEA", territory: "GUYAN", attachPrefix: "8517130000", rawRate: "17 %" }),
  row({ measureType: "ORA", territory: "GUYAN", attachPrefix: "8517130000", rawRate: "3 %" }),
  row({ measureType: "TVA", territory: "GUYAN", rawRate: "NAPPL" }),
  row({ measureType: "TVA", territory: "MGPRE", attachPrefix: "8517", rawRate: "8.5 %" }),
]

test.group("RitaTaxRules", () => {
  test("lists every attach prefix of a code", ({ assert }) => {
    assert.deepEqual(attachPrefixesOf("8517"), ["", "8", "85", "851", "8517"])
  })

  test("resolves the nominal Z002 rate attached to the exact code", ({ assert }) => {
    const reunion = resolveTaxes(SMARTPHONE_ROWS, "8517130000", DATE).find(
      (t) => t.territory === "REUNI",
    )

    assert.deepInclude(reunion, { om: 4, omr: 2.5, tva: 8.5, omLegalBasis: "LOI 2015.0762" })
  })

  test("prefers the exact code over a chapter-wide rate", ({ assert }) => {
    const rows = [
      row({ attachPrefix: "85", rawRate: "10 %" }),
      row({ attachPrefix: "851713", rawRate: "4 %" }),
    ]
    const [reunion] = resolveTaxes(rows, "8517130000", DATE)

    assert.equal(reunion.om, 4)
  })

  test("ignores measures attached to another code", ({ assert }) => {
    const rows = [row({ attachPrefix: "8518", rawRate: "10.5 %" })]
    const [reunion] = resolveTaxes(rows, "8517130000", DATE)

    assert.isNull(reunion.om)
  })

  test("ignores measures not in force on the date", ({ assert }) => {
    const rows = [
      row({ attachPrefix: "8517", rawRate: "7 %", endDate: "2021-12-31" }),
      row({ attachPrefix: "85", rawRate: "4 %" }),
      row({ attachPrefix: "851713", rawRate: "1 %", startDate: "2027-01-01" }),
    ]
    const [reunion] = resolveTaxes(rows, "8517130000", DATE)

    assert.equal(reunion.om, 4)
  })

  test("maps an out-of-scope VAT to 0", ({ assert }) => {
    const guyane = resolveTaxes(SMARTPHONE_ROWS, "8517130000", DATE).find(
      (t) => t.territory === "GUYAN",
    )

    assert.deepInclude(guyane, { om: 17, omr: 3, tva: 0 })
  })

  test("falls back to the V002 VAT when the heading is split by CANA", ({ assert }) => {
    const rows = [
      row({
        measureType: "TVA",
        territory: "MGPRE",
        attachPrefix: "8523",
        cana: "V002",
        rawRate: "8.5 %",
      }),
      row({
        measureType: "TVA",
        territory: "MGPRE",
        attachPrefix: "8523",
        cana: "V084",
        rawRate: "2.1 %",
      }),
    ]
    const [reunion] = resolveTaxes(rows, "8523511000", DATE)

    assert.equal(reunion.tva, 8.5)
  })

  test("leaves a tax null when RITA has no usable rate", ({ assert }) => {
    const [reunion] = resolveTaxes([row({ cana: "Z771", rawRate: "5 %" })], "8517130000", DATE)

    assert.deepInclude(reunion, { om: null, omr: null, tva: null })
  })
})
