import type { Product } from "@taxdom/types"
import { count, desc, eq, type InferSelectModel, ilike, sql } from "drizzle-orm"
import type { NodePgDatabase } from "drizzle-orm/node-postgres"
import { v7 as uuidv7 } from "uuid"

import type * as schema from "#database/schema"
import { categories, products, templateProducts } from "#database/schema"
import { BadRequestError, ConflictError, NotFoundError } from "#exceptions/ServiceErrors"
import { normalizeName } from "#lib/normalize_name"
import { invalidateTaxesCache } from "#services/GetProductTaxesService"

type DB = NodePgDatabase<typeof schema>

const productRelations = {
  category: {
    columns: { categoryID: true, categoryName: true },
    with: {
      tax: { columns: { taxID: true, tva: true, om: true, omr: true } },
    },
  },
} as const

type ProductQueryResult = InferSelectModel<typeof products> & {
  category: Pick<InferSelectModel<typeof categories>, "categoryID" | "categoryName"> & {
    tax: { taxID: string; tva: string; om: string; omr: string }
  }
}

function toDecimalNumber(value: unknown): number {
  const num = Number(value)
  if (Number.isNaN(num)) {
    throw new BadRequestError(`Invalid decimal value: ${String(value)}`)
  }
  return num
}

function mapProduct(row: ProductQueryResult): Product {
  return {
    productID: row.productID,
    productName: row.productName,
    category: {
      categoryID: row.category.categoryID,
      categoryName: row.category.categoryName,
    },
    tax: {
      taxID: row.category.tax.taxID,
      tva: toDecimalNumber(row.category.tax.tva),
      om: toDecimalNumber(row.category.tax.om),
      omr: toDecimalNumber(row.category.tax.omr),
    },
    nomenclatureCode: row.nomenclatureCode ?? null,
    createdAt: row.createdAt ?? new Date(),
    updatedAt: row.updatedAt ?? new Date(),
  }
}

export type CreateProductInput = {
  productName: string
  categoryID: string
  nomenclatureCode?: string | null
}

export type UpdateProductInput = CreateProductInput

export type ProductCountResult = {
  products_count: number
}

export type RecentProductResult = {
  productID: string
  productName: string
  categoryName: string
  createdAt: Date | null
}

export type ProductSearchHit = {
  productName: string
  categoryID: string
  categoryName: string
  nomenclatureCode: string | null
}

export type CategoryDistributionResult = {
  categoryID: string
  categoryName: string
  count: number
}

export type PaginatedProductsResult = {
  data: Product[]
  total: number
  page: number
  limit: number
  totalPages: number
}

function validateNomenclatureHierarchy(
  productCode: string,
  categoryCode: string | null | undefined,
): void {
  // A full 10-digit category code is the representative the simulator falls back
  // on, not a prefix its products must share.
  if (!categoryCode || categoryCode.length === 10) return
  if (!productCode.startsWith(categoryCode)) {
    throw new BadRequestError(
      `Le code SH produit "${productCode}" doit commencer par le préfixe de la catégorie "${categoryCode}"`,
    )
  }
}

function validateProductName(name: string): string {
  const normalized = normalizeName(name)
  if (normalized.length === 0) {
    throw new BadRequestError("Product name cannot be empty")
  }
  if (normalized.length > 255) {
    throw new BadRequestError("Product name cannot exceed 255 characters")
  }
  return normalized
}

export class ProductService {
  constructor(private db: DB) {}

  /**
   * Returns the total number of products in the database.
   */
  async count(): Promise<ProductCountResult> {
    const total = await this.db.select({ count: count() }).from(products)
    return { products_count: total[0].count }
  }

  /**
   * Finds catalogue products whose name contains the query (case-insensitive),
   * exact match first, then prefix matches, then alphabetical.
   */
  async searchByName(query: string, limit = 10): Promise<ProductSearchHit[]> {
    // Escape LIKE wildcards so user input is matched literally.
    const literal = query.replace(/[\\%_]/g, "\\$&")
    return this.db
      .select({
        productName: products.productName,
        categoryID: products.categoryID,
        categoryName: categories.categoryName,
        nomenclatureCode: products.nomenclatureCode,
      })
      .from(products)
      .innerJoin(categories, eq(products.categoryID, categories.categoryID))
      .where(ilike(products.productName, `%${literal}%`))
      .orderBy(
        sql`lower(${products.productName}) = lower(${query}) desc`,
        sql`${products.productName} ilike ${`${literal}%`} desc`,
        products.productName,
      )
      .limit(limit)
  }

  /**
   * Fetches the most recently created products with their category name.
   * @param limit - Number of products to retrieve (default: 5).
   */
  async findRecent(limit = 5): Promise<{ recent_products: RecentProductResult[] }> {
    const recentProducts = await this.db.query.products.findMany({
      orderBy: (products, { desc }) => [desc(products.createdAt)],
      limit,
      with: { category: { columns: { categoryName: true } } },
    })

    return {
      recent_products: recentProducts.map((p) => ({
        productID: p.productID,
        productName: p.productName,
        categoryName: p.category.categoryName,
        createdAt: p.createdAt,
      })),
    }
  }

  /**
   * Get the distribution of products by category, largest category first.
   * @returns Object containing the distribution array.
   */
  async findDistributionByCategory(): Promise<{
    distribution: CategoryDistributionResult[]
  }> {
    const dist = await this.db
      .select({
        categoryID: categories.categoryID,
        categoryName: categories.categoryName,
        count: count(),
      })
      .from(products)
      .innerJoin(categories, eq(products.categoryID, categories.categoryID))
      .groupBy(categories.categoryID, categories.categoryName)
      .orderBy(desc(count()), categories.categoryName)

    return { distribution: dist }
  }

  /**
   * Retrieves a paginated list of products with their related data.
   * @param page - Page number (default: 1).
   * @param limit - Number of items per page (default: 20).
   * @returns Paginated result containing products and metadata.
   */
  async findAllPaginated(page = 1, limit = 20): Promise<PaginatedProductsResult> {
    const offset = (page - 1) * limit

    const [totalResult, productsData] = await Promise.all([
      this.db.select({ count: count() }).from(products),
      this.db.query.products.findMany({
        limit,
        offset,
        with: productRelations,
        orderBy: (products, { desc }) => [desc(products.createdAt)],
      }),
    ])

    const total = totalResult[0].count
    const totalPages = Math.ceil(total / limit)

    return {
      data: productsData.map(mapProduct),
      total,
      page,
      limit,
      totalPages,
    }
  }

  /**
   * Finds a single product by its ID with all relations.
   * @param productId - The product UUID.
   * @returns The matching product.
   * @throws NotFoundError if the product does not exist.
   */
  async findById(productId: string): Promise<Product> {
    const productData = await this.db.query.products.findFirst({
      where: eq(products.productID, productId),
      with: productRelations,
    })

    if (!productData) {
      throw new NotFoundError("Product not found")
    }

    return mapProduct(productData)
  }

  /**
   * Creates a new product after validating its category.
   * @param input - Product creation payload.
   * @returns The newly created product.
   * @throws ConflictError if a product with the same name already exists.
   * @throws BadRequestError if the category does not exist.
   */
  async create(input: CreateProductInput): Promise<Product> {
    const trimmedName = validateProductName(input.productName)

    const productData = await this.db.transaction(async (tx) => {
      const existingProduct = await tx.query.products.findFirst({
        where: eq(products.productName, trimmedName),
      })
      if (existingProduct) {
        throw new ConflictError("A product with this name already exists")
      }

      const category = await this.findCategory(tx, input.categoryID)

      if (input.nomenclatureCode) {
        validateNomenclatureHierarchy(input.nomenclatureCode, category.nomenclatureCode)
      }

      const productID = uuidv7()

      await tx.insert(products).values({
        productID,
        productName: trimmedName,
        categoryID: category.categoryID,
        nomenclatureCode: input.nomenclatureCode ?? null,
      })

      const created = await tx.query.products.findFirst({
        where: eq(products.productID, productID),
        with: productRelations,
      })

      if (!created) {
        throw new NotFoundError("Product not found after creation")
      }

      return created
    })

    await invalidateTaxesCache()
    return mapProduct(productData)
  }

  /**
   * Updates an existing product after checking for name conflicts and validating its category.
   * @param productId - The product UUID to update.
   * @param input - Product update payload.
   * @returns The updated product.
   * @throws NotFoundError if the product does not exist.
   * @throws ConflictError if another product already uses the same name.
   * @throws BadRequestError if the category does not exist.
   */
  async update(productId: string, input: UpdateProductInput): Promise<Product> {
    const trimmedName = validateProductName(input.productName)

    const productData = await this.db.transaction(async (tx) => {
      const existingProduct = await tx.query.products.findFirst({
        where: eq(products.productID, productId),
      })
      if (!existingProduct) {
        throw new NotFoundError("Product not found")
      }

      const duplicateProduct = await tx.query.products.findFirst({
        where: eq(products.productName, trimmedName),
      })
      if (duplicateProduct && duplicateProduct.productID !== productId) {
        throw new ConflictError("A product with this name already exists")
      }

      const category = await this.findCategory(tx, input.categoryID)

      if (input.nomenclatureCode) {
        validateNomenclatureHierarchy(input.nomenclatureCode, category.nomenclatureCode)
      }

      await tx
        .update(products)
        .set({
          productName: trimmedName,
          categoryID: category.categoryID,
          // Omitted means unchanged: the dashboard edit form never sends the code
          ...(input.nomenclatureCode !== undefined && {
            nomenclatureCode: input.nomenclatureCode ?? null,
          }),
          updatedAt: new Date(),
        })
        .where(eq(products.productID, productId))

      const updated = await tx.query.products.findFirst({
        where: eq(products.productID, productId),
        with: productRelations,
      })

      if (!updated) {
        throw new NotFoundError("Product not found after update")
      }

      return updated
    })

    await invalidateTaxesCache()
    return mapProduct(productData)
  }

  /**
   * Deletes a product by ID if it is not linked to any template.
   * @param productId - The product UUID to delete.
   * @throws NotFoundError if the product does not exist.
   * @throws BadRequestError if the product is linked to one or more templates.
   */
  async delete(productId: string): Promise<void> {
    await this.db.transaction(async (tx) => {
      const existingProduct = await tx.query.products.findFirst({
        where: eq(products.productID, productId),
      })

      if (!existingProduct) {
        throw new NotFoundError("Product not found")
      }

      const relatedTemplates = await tx
        .select({ count: count() })
        .from(templateProducts)
        .where(eq(templateProducts.productID, productId))

      const templateCount = relatedTemplates[0]?.count ?? 0
      if (templateCount > 0) {
        throw new BadRequestError(
          `Cannot delete this product because it is linked to ${templateCount} template(s). Please remove this product from the templates first.`,
        )
      }

      await tx.delete(products).where(eq(products.productID, productId))
    })

    await invalidateTaxesCache()
  }

  /**
   * Loads the category a product is about to be linked to.
   * @throws BadRequestError if the category does not exist.
   */
  private async findCategory(tx: DB, categoryID: string) {
    const category = await tx.query.categories.findFirst({
      where: eq(categories.categoryID, categoryID),
    })

    if (!category) {
      throw new BadRequestError("The specified category does not exist")
    }

    return category
  }
}
