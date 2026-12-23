import { readFileSync } from "node:fs"
import app from "@adonisjs/core/services/app"
import { and, eq, inArray, sql } from "drizzle-orm"
import type { NodePgDatabase } from "drizzle-orm/node-postgres"

import type * as schema from "#database/schema"
import { categories, customsNomenclatures, products } from "#database/schema"
import { normalizeName } from "#lib/normalize_name"

type DB = NodePgDatabase<typeof schema>

/** One tariff-homogeneous category and the nomenclature code of each of its products. */
export type CatalogueCategory = {
  categoryName: string
  nomenclatureCode: string
  products: Record<string, string>
}

export type CatalogueResult = {
  categoriesCreated: string[]
  productsUpdated: number
  unmatchedProducts: string[]
}

export class CatalogueCategoriesService {
  constructor(private db: DB) {}

  readSeed(): CatalogueCategory[] {
    return JSON.parse(
      readFileSync(app.makePath("database/seeds/catalogue_categories.json"), "utf-8"),
    )
  }

  /**
   * Creates the missing categories and moves each listed product into its category
   * with its own code. Every code must be declarable (`type = 1`): RITA only
   * publishes rates for those.
   */
  async apply(entries: CatalogueCategory[]): Promise<CatalogueResult> {
    const codes = [
      ...new Set(entries.flatMap((e) => [e.nomenclatureCode, ...Object.values(e.products)])),
    ]
    const declarable = await this.db
      .select({ code: customsNomenclatures.code })
      .from(customsNomenclatures)
      .where(and(inArray(customsNomenclatures.code, codes), eq(customsNomenclatures.type, 1)))
    const known = new Set(declarable.map((row) => row.code))
    const invalid = codes.filter((code) => !known.has(code))
    if (invalid.length > 0) {
      throw new Error(`Codes absents ou non déclarables : ${invalid.join(", ")}`)
    }

    return this.db.transaction(async (tx) => {
      const result: CatalogueResult = {
        categoriesCreated: [],
        productsUpdated: 0,
        unmatchedProducts: [],
      }

      for (const entry of entries) {
        const names = Object.keys(entry.products)
        const matched = await tx
          .select({ name: sql<string>`upper(${products.productName})`, taxID: categories.taxID })
          .from(products)
          .innerJoin(categories, eq(products.categoryID, categories.categoryID))
          .where(inArray(sql`upper(${products.productName})`, names))

        const matchedNames = new Set(matched.map((row) => row.name))
        result.unmatchedProducts.push(...names.filter((name) => !matchedNames.has(name)))

        const categoryName = normalizeName(entry.categoryName)
        let category = await tx.query.categories.findFirst({
          where: sql`upper(${categories.categoryName}) = ${categoryName}`,
        })
        if (!category) {
          // New categories keep the tax row of their products' current category as the
          // fallback for codes RITA has no rate for.
          if (matched.length === 0) continue
          ;[category] = await tx
            .insert(categories)
            .values({
              categoryName,
              taxID: matched[0].taxID,
              nomenclatureCode: entry.nomenclatureCode,
            })
            .returning()
          result.categoriesCreated.push(categoryName)
        } else {
          await tx
            .update(categories)
            .set({ categoryName, nomenclatureCode: entry.nomenclatureCode })
            .where(eq(categories.categoryID, category.categoryID))
        }

        for (const [name, code] of Object.entries(entry.products)) {
          if (!matchedNames.has(name)) continue
          const updated = await tx
            .update(products)
            .set({ categoryID: category.categoryID, nomenclatureCode: code, updatedAt: new Date() })
            .where(sql`upper(${products.productName}) = ${name}`)
            .returning({ productID: products.productID })
          result.productsUpdated += updated.length
        }
      }

      return result
    })
  }
}
