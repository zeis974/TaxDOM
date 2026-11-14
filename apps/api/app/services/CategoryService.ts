import type { Category } from "@taxdom/types"
import { and, count, eq, ne, sql } from "drizzle-orm"
import type { NodePgDatabase } from "drizzle-orm/node-postgres"
import { v7 as uuidv7 } from "uuid"

import type * as schema from "#database/schema"
import { categories, products, taxes } from "#database/schema"
import { BadRequestError, ConflictError, NotFoundError } from "#exceptions/ServiceErrors"
import { normalizeName } from "#lib/normalize_name"
import { invalidateTaxesCache } from "#services/GetProductTaxesService"

type DB = NodePgDatabase<typeof schema>

export type CategoryCountResult = {
  categories_count: number
}

export type CreateCategoryInput = {
  categoryName: string
  tva: number
  om: number
  omr: number
}

export type UpdateCategoryInput = {
  categoryName: string
  taxID?: string
  nomenclatureCode?: string | null
}

/**
 * `relatedProducts` is counted in SQL so listing categories never loads the
 * product rows themselves.
 */
function categoryQuery(executor: DB) {
  return executor
    .select({
      categoryID: categories.categoryID,
      categoryName: categories.categoryName,
      taxID: categories.taxID,
      nomenclatureCode: categories.nomenclatureCode,
      tva: taxes.tva,
      om: taxes.om,
      omr: taxes.omr,
      relatedProducts: sql<number>`(
        select count(*) from ${products} where ${products.categoryID} = ${categories.categoryID}
      )`.mapWith(Number),
    })
    .from(categories)
    .innerJoin(taxes, eq(categories.taxID, taxes.taxID))
}

type CategoryRow = Awaited<ReturnType<ReturnType<typeof categoryQuery>["execute"]>>[number]

function mapCategory(row: CategoryRow): Category {
  return {
    categoryID: row.categoryID,
    categoryName: row.categoryName,
    taxID: row.taxID,
    nomenclatureCode: row.nomenclatureCode ?? null,
    taxes: {
      tva: Number(row.tva),
      om: Number(row.om),
      omr: Number(row.omr),
    },
    relatedProducts: row.relatedProducts,
  }
}

export class CategoryService {
  constructor(private db: DB) {}

  /**
   * Returns the total number of categories in the database.
   */
  async count(): Promise<CategoryCountResult> {
    const total = await this.db.select({ count: count() }).from(categories)
    return { categories_count: total[0].count }
  }

  /**
   * Fetches all categories with their tax rates and product counts.
   */
  async findAll(): Promise<Category[]> {
    const rows = await categoryQuery(this.db).orderBy(categories.categoryName)
    return rows.map(mapCategory)
  }

  /**
   * Finds a single category by its ID with its tax rates and product count.
   * @throws NotFoundError if the category does not exist.
   */
  async findById(categoryId: string): Promise<Category> {
    return this.loadCategory(this.db, categoryId)
  }

  private async loadCategory(executor: DB, categoryId: string): Promise<Category> {
    const [row] = await categoryQuery(executor).where(eq(categories.categoryID, categoryId))
    if (!row) {
      throw new NotFoundError("Category not found")
    }
    return mapCategory(row)
  }

  /**
   * Creates a new category with get-or-create tax logic.
   * @throws ConflictError if a category with the same name already exists.
   */
  async create(input: CreateCategoryInput): Promise<Category> {
    const normalizedName = normalizeName(input.categoryName)

    const category = await this.db.transaction(async (tx) => {
      const existingCategory = await tx.query.categories.findFirst({
        where: eq(categories.categoryName, normalizedName),
      })

      if (existingCategory) {
        throw new ConflictError("A category with this name already exists")
      }

      const existingTax = await tx.query.taxes.findFirst({
        where: (taxes, { eq, and }) =>
          and(
            eq(taxes.tva, String(input.tva)),
            eq(taxes.om, String(input.om)),
            eq(taxes.omr, String(input.omr)),
          ),
      })

      let taxID: string

      if (existingTax) {
        taxID = existingTax.taxID
      } else {
        const newTaxID = uuidv7()
        const newTax = await tx
          .insert(taxes)
          .values({
            taxID: newTaxID,
            tva: String(input.tva),
            om: String(input.om),
            omr: String(input.omr),
          })
          .returning()

        taxID = newTax[0].taxID
      }

      const categoryID = uuidv7()

      const newCategory = await tx
        .insert(categories)
        .values({
          categoryID,
          categoryName: normalizedName,
          taxID,
        })
        .returning()

      return this.loadCategory(tx, newCategory[0].categoryID)
    })

    await invalidateTaxesCache()
    return category
  }

  /**
   * Updates an existing category.
   * @throws NotFoundError if the category does not exist.
   * @throws ConflictError if another category already uses the same name.
   * @throws BadRequestError if the specified tax does not exist.
   */
  async update(categoryId: string, input: UpdateCategoryInput): Promise<Category> {
    const category = await this.db.transaction(async (tx) => {
      const existingCategory = await tx.query.categories.findFirst({
        where: eq(categories.categoryID, categoryId),
      })

      if (!existingCategory) {
        throw new NotFoundError("Category not found")
      }

      const normalizedName = normalizeName(input.categoryName)

      const duplicateCategory = await tx.query.categories.findFirst({
        where: and(
          eq(categories.categoryName, normalizedName),
          ne(categories.categoryID, categoryId),
        ),
      })

      if (duplicateCategory) {
        throw new ConflictError("A category with this name already exists")
      }

      const updateData: Partial<typeof categories.$inferInsert> = {
        categoryName: normalizedName,
      }

      if (input.nomenclatureCode !== undefined) {
        updateData.nomenclatureCode = input.nomenclatureCode ?? null
      }

      if (input.taxID !== undefined) {
        const taxExists = await tx.query.taxes.findFirst({
          where: eq(taxes.taxID, input.taxID),
        })

        if (!taxExists) {
          throw new BadRequestError("The specified tax does not exist")
        }

        updateData.taxID = input.taxID
      }

      await tx.update(categories).set(updateData).where(eq(categories.categoryID, categoryId))

      return this.loadCategory(tx, categoryId)
    })

    await invalidateTaxesCache()
    return category
  }

  /**
   * Deletes a category by ID if it is not linked to any products.
   * @throws NotFoundError if the category does not exist.
   * @throws BadRequestError if the category is linked to products.
   */
  async delete(categoryId: string): Promise<void> {
    await this.db.transaction(async (tx) => {
      const existingCategory = await tx.query.categories.findFirst({
        where: eq(categories.categoryID, categoryId),
      })

      if (!existingCategory) {
        throw new NotFoundError("Category not found")
      }

      const relatedProductsCount = await tx
        .select({ count: count() })
        .from(products)
        .where(eq(products.categoryID, categoryId))

      if (relatedProductsCount[0]?.count > 0) {
        throw new BadRequestError(
          `Cannot delete this category because it is linked to ${relatedProductsCount[0].count} product(s). Please delete or reassign these products first.`,
        )
      }

      await tx.delete(categories).where(eq(categories.categoryID, categoryId))
    })

    await invalidateTaxesCache()
  }
}
