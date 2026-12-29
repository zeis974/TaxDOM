import { test } from "@japa/runner"

import { db } from "#config/database"
import {
  categories,
  customsDutyRates,
  origins,
  products,
  taxes,
  territories,
} from "#database/schema"
import { truncateDatabase } from "#tests/helpers/database"

// Front-loading washing machines: the OM differs between most DOM, down to 0 in Mayotte.
const CODE = "8450111100"

// Every OM, OMR and VAT row RITA publishes for the code, read on 2026-12-24.
const RITA_ROWS: [string, string, string, string | null, string][] = [
  ["OEA", "REUNI", CODE, "Z002", "4 %"],
  ["OEA", "REUNI", CODE, "Z771", "Conditions"],
  ["OEA", "REUNI", CODE, "ZK86", "1 %"],
  ["ORA", "REUNI", CODE, "Z002", "2.5 %"],
  ["ORA", "REUNI", CODE, "Z771", "Conditions"],
  ["ORA", "REUNI", CODE, "ZK86", "4 %"],
  ["OEA", "GUADE", "84", null, "Conditions"],
  ["ORA", "GUADE", "84", null, "Conditions"],
  ["OEA", "GUADE", CODE, null, "7 %"],
  ["ORA", "GUADE", CODE, null, "2.5 %"],
  ["OEA", "MARTI", "84", null, "Conditions"],
  ["ORA", "MARTI", "84", null, "Conditions"],
  ["OEA", "MARTI", CODE, null, "7 %"],
  ["ORA", "MARTI", CODE, null, "3 %"],
  ["OEA", "GUYAN", "84", null, "Conditions"],
  ["ORA", "GUYAN", "84", null, "Conditions"],
  ["OEA", "GUYAN", CODE, null, "17 %"],
  ["ORA", "GUYAN", CODE, null, "3 %"],
  ["TVA", "GUYAN", "84", null, "NAPPL"],
  ["OEA", "MAYOT", CODE, null, "0 %"],
  ["ORA", "MAYOT", CODE, null, "5 %"],
  ["TVA", "MAYOT", "84", null, "NAPPL"],
  ["TVA", "MGPRE", "8450", null, "8.5 %"],
]

const DOM = [
  { territory: "REUNION", expected: { om: 4, omr: 2.5, tva: 8.5 } },
  { territory: "GUADELOUPE", expected: { om: 7, omr: 2.5, tva: 8.5 } },
  { territory: "MARTINIQUE", expected: { om: 7, omr: 3, tva: 8.5 } },
  { territory: "GUYANE", expected: { om: 17, omr: 3, tva: 0 } },
  { territory: "MAYOTTE", expected: { om: 0, omr: 5, tva: 0 } },
]

async function seedCatalogue() {
  // Rates no DOM has, so a silent fallback to the category would fail the test
  const [tax] = await db.insert(taxes).values({ tva: "99", om: "99", omr: "99" }).returning()
  const [category] = await db
    .insert(categories)
    .values({ categoryName: "ÉLECTROMÉNAGER", taxID: tax.taxID })
    .returning()
  await db
    .insert(products)
    .values({ productName: "LAVE-LINGE", categoryID: category.categoryID, nomenclatureCode: CODE })
  await db.insert(origins).values({ originName: "CHINE" })
  await db.insert(territories).values(DOM.map(({ territory }) => ({ territoryName: territory })))
  await db.insert(customsDutyRates).values(
    RITA_ROWS.map(([measureType, territory, attachPrefix, cana, rawRate], index) => ({
      measureID: `MEASURE-${index}`,
      territory,
      domain: measureType === "TVA" ? "FISCALITES" : "OCTROIMER",
      measureType,
      attachPrefix,
      cana,
      rawRate,
      crawledAt: "2026-12-24",
    })),
  )
}

test.group("Rates of the five DOM", (group) => {
  group.each.setup(async () => {
    await truncateDatabase()
    await seedCatalogue()
  })

  test("serves the rates RITA publishes for {territory}")
    .with(DOM)
    .run(async ({ client }, { territory, expected }) => {
      const response = await client
        .post("/v1/public/products/taxes")
        .header("X-Api-Key", "test-api-key")
        .json({ product: "LAVE-LINGE", origin: "CHINE", territory })

      response.assertStatus(200)
      response.assertBody({ product: "LAVE-LINGE", taxes: expected })
    })
})
