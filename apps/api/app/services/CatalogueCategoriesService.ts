import { readFileSync } from "node:fs"
import app from "@adonisjs/core/services/app"
import { and, eq, inArray, sql } from "drizzle-orm"
import type { NodePgDatabase } from "drizzle-orm/node-postgres"

import type * as schema from "#database/schema"
import { categories, customsNomenclatures, products, taxes } from "#database/schema"
import { normalizeName } from "#lib/normalize_name"

type DB = NodePgDatabase<typeof schema>

/** A category and its products, each with its own code and the everyday names it answers to. */
export type CatalogueCategory = {
  categoryName: string
  nomenclatureCode: string
  products: Record<string, { code: string; aliases?: string[] }>
}

export type CatalogueResult = {
  categoriesCreated: string[]
  productsCreated: number
  productsUpdated: number
}

export class CatalogueCategoriesService {
  constructor(private db: DB) {}

  readSeed(): CatalogueCategory[] {
    return JSON.parse(
      readFileSync(app.makePath("database/seeds/catalogue_categories.json"), "utf-8"),
    )
  }

  /** The codes of the entries that the nomenclature does not let anyone declare. */
  async undeclarableCodes(entries: CatalogueCategory[]): Promise<string[]> {
    const codes = [
      ...new Set(
        entries.flatMap((e) => [
          e.nomenclatureCode,
          ...Object.values(e.products).map((p) => p.code),
        ]),
      ),
    ]
    const declarable = await this.db
      .select({ code: customsNomenclatures.code })
      .from(customsNomenclatures)
      .where(and(inArray(customsNomenclatures.code, codes), eq(customsNomenclatures.type, 1)))
    const known = new Set(declarable.map((row) => row.code))
    return codes.filter((code) => !known.has(code))
  }

  /**
   * Creates the missing categories and products, and gives each listed product its
   * category, code and aliases. Products absent from the entries are left alone. Every
   * code must be declarable (`type = 1`): RITA only publishes rates for those.
   */
  async apply(entries: CatalogueCategory[]): Promise<CatalogueResult> {
    const invalid = await this.undeclarableCodes(entries)
    if (invalid.length > 0) {
      throw new Error(`Codes absents ou non déclarables : ${invalid.join(", ")}`)
    }

    return this.db.transaction(async (tx) => {
      const result: CatalogueResult = {
        categoriesCreated: [],
        productsCreated: 0,
        productsUpdated: 0,
      }

      // Only read for a product without customs code
      const [fallback] = await tx.select().from(taxes).orderBy(taxes.taxID).limit(1)
      if (!fallback) throw new Error("La table taxes est vide : lancez db:seed")

      for (const entry of entries) {
        const categoryName = normalizeName(entry.categoryName)
        let category = await tx.query.categories.findFirst({
          where: sql`upper(${categories.categoryName}) = ${categoryName}`,
        })
        if (!category) {
          // It keeps the tax row of the products it takes over, when there are some
          const [current] = await tx
            .select({ taxID: categories.taxID })
            .from(products)
            .innerJoin(categories, eq(products.categoryID, categories.categoryID))
            .where(
              inArray(
                sql`upper(${products.productName})`,
                Object.keys(entry.products).map(normalizeName),
              ),
            )
            .orderBy(products.productName)
            .limit(1)
          ;[category] = await tx
            .insert(categories)
            .values({
              categoryName,
              taxID: current?.taxID ?? fallback.taxID,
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

        for (const [name, { code, aliases = [] }] of Object.entries(entry.products)) {
          const values = { categoryID: category.categoryID, nomenclatureCode: code, aliases }
          const updated = await tx
            .update(products)
            .set({ ...values, updatedAt: new Date() })
            .where(sql`upper(${products.productName}) = ${normalizeName(name)}`)
            .returning({ productID: products.productID })
          if (updated.length === 0) {
            await tx.insert(products).values({ ...values, productName: normalizeName(name) })
            result.productsCreated += 1
          }
          result.productsUpdated += updated.length
        }
      }

      return result
    })
  }
}
