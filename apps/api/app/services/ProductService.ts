import type { Product } from "@taxdom/types"
import { count, desc, eq, type InferSelectModel, type SQL, sql } from "drizzle-orm"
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
  productID: string
  productName: string
  categoryID: string
  categoryName: string
  nomenclatureCode: string | null
  /** Relevance of the hit, in [0, 1]: 1 is an exact name match. */
  score: number
  /** True when the normalized product name equals the normalized query. */
  named: boolean
  /** True when the name or an alias equals the query, with or without its model number. */
  exact: boolean
  /** True when every meaningful word of the query is a word of the product name or aliases. */
  complete: boolean
  /** True when the query holds every word of one name the product goes by. */
  whole: boolean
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

// Relevance weights of `searchByName`, calibrated on the queries of `products_search.spec.ts`.
const WEIGHT_COVERAGE = 0.55
const WEIGHT_SIMILARITY = 0.25
const WEIGHT_EXACT = 0.1
const WEIGHT_HEAD = 0.1

/** Below this, two words are different words rather than a typo of each other. */
const TYPO_SIMILARITY_FLOOR = 0.5
/** Above this, the typo is close enough to answer without asking ("casquette" is not "casque"). */
const SURE_WORD_SCORE = 0.6
const PARTIAL_WORD_SCORE = 0.7
/** Single characters carry no signal and would match every name. */
const MIN_TOKEN_LENGTH = 2
/** Trigrams are unreliable below 3 characters, so short words must match literally. */
const MIN_FUZZY_TOKEN_LENGTH = 3
/** Tokens shorter than this are usually models or noise ("pc", "15"). */
const SHORT_TOKEN_LENGTH = 3
const SHORT_TOKEN_WEIGHT = 0.5

/** Articles and prepositions: they must not weigh as the head of the phrase. */
const STOP_WORDS = new Set(
  "au aux avec ce cette de des du en et la le les ma mes mon ou pour un une".split(" "),
)

/** Model numbers and sizes: "iphone 15", "galaxy s24", "64 go". Not "3d" nor "ps5". */
const MODEL_OR_SIZE = /\b[a-z]?\d+\s*(cm|gb|go|kg|mm|tb|to)?\b/gi

/** A number or a unit ("15", "128go") does not tell two products apart. */
const MEASURE_TOKEN = /^(?:\d+|\d*(?:cm|gb|go|kg|ml|mm|mo|tb|to))$/

/** Punctuation left on its own, or ending a word: "( )", "usb .", "noire,". */
const LOOSE_PUNCTUATION = /(?<!\S)\p{P}+(?!\S)|[,.;:]+(?!\S)/gu

/** The query without its models and sizes, spaced like a label. */
function withoutReferences(query: string): string {
  return query
    .replace(MODEL_OR_SIZE, "")
    .replace(LOOSE_PUNCTUATION, " ")
    .replace(/\s+/g, " ")
    .trim()
}

type QueryToken = {
  token: string
  weight: number
  ordinal: number
  /** Whether a product has to match it to be answered without asking. */
  required: boolean
}

/**
 * Splits a query into accent-folded words, weighting each by its position:
 * the head of the phrase ("souris" in "souris sans fil") must dominate the
 * attributes that follow it.
 */
function tokenizeQuery(query: string): QueryToken[] {
  return (
    query
      .normalize("NFD")
      .replace(/\p{Diacritic}/gu, "")
      .toLowerCase()
      // NFD keeps ligatures whole while `unaccent` spells them out on the SQL side
      .replace(/œ/g, "oe")
      .replace(/æ/g, "ae")
      .split(/[^a-z0-9]+/)
      .filter((token) => token.length >= MIN_TOKEN_LENGTH && !STOP_WORDS.has(token))
      .map((token, ordinal) => ({
        token,
        weight: (token.length < SHORT_TOKEN_LENGTH ? SHORT_TOKEN_WEIGHT : 1) / (ordinal + 1),
        ordinal,
        required: !MEASURE_TOKEN.test(token),
      }))
  )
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
   * Finds catalogue products matching a free-text query, best match first.
   *
   * Matching is lexical and done entirely in SQL: the query is split into
   * words, normalized with `unaccent`/`lower`, and each word is matched against
   * the labels of a product, its name and its aliases (exact word, typo, then part of a word).
   * A label is scored from four terms — weighted word coverage of the query, whole-label
   * similarity, an exact/prefix bonus and a head-of-phrase bonus — so "souris sans fil" ranks
   * SOURIS above ÉCOUTEURS SANS FIL, and a product is worth its best label. Unavailable
   * products are never returned.
   */
  async searchByName(query: string, limit = 10): Promise<ProductSearchHit[]> {
    const tokens = tokenizeQuery(query)
    if (tokens.length === 0) return []

    const tokenValues = sql.join(
      tokens.map(
        (token) =>
          sql`(${token.token}::text, ${String(token.weight)}::numeric, ${token.ordinal}::int, ${token.required}::boolean)`,
      ),
      sql`, `,
    )
    const tokenSource = sql`(values ${tokenValues}) as t(token, weight, ordinal, required)`
    const label = sql`label.name`
    const normalizedQuery = sql`unaccent(lower(${query}))`
    const genericQuery = sql`unaccent(lower(${withoutReferences(query)}))`

    // An exact word scores 1, a typo its similarity to the closest whole word.
    // `strict_word_similarity` compares whole words, so "télé" is not a "téléphone".
    const wordMatch = (text: SQL) => {
      const typoSimilarity = sql`strict_word_similarity(t.token, ${text})::float8`
      return sql`case
        when t.token = any (regexp_split_to_array(${text}, '[^a-z0-9]+')) then 1.0
        when length(t.token) >= ${MIN_FUZZY_TOKEN_LENGTH}
          and ${typoSimilarity} >= ${TYPO_SIMILARITY_FLOOR}::float8 then ${typoSimilarity}
        else 0.0
      end`
    }
    // Part of a word is a weaker clue, needed while the visitor is still typing.
    const tokenMatch = sql`greatest(
      ${wordMatch(label)},
      case when ${label} like '%' || t.token || '%' then ${PARTIAL_WORD_SCORE}::float8 else 0.0 end
    )`

    // Word coverage of the query, position-weighted, plus how well its head word
    // matched: the head is what tells "souris sans fil" from "écouteurs sans fil".
    const coverage = sql`(
      select sum(t.weight * ${tokenMatch}) / nullif(sum(t.weight), 0) from ${tokenSource}
    )`
    const headMatch = sql`coalesce((
      select max(
        case
          when t.ordinal = 0 and length(t.token) >= ${SHORT_TOKEN_LENGTH}
            then ${tokenMatch}::float8
          else 0.0
        end
      )
      from ${tokenSource}
    ), 0)`
    const exact = sql`${label} in (${normalizedQuery}, ${genericQuery})`
    const exactBonus = sql`case
      when ${exact} then 1.0
      when position(${label} in ${normalizedQuery}) > 0
        or position(${normalizedQuery} in ${label}) > 0 then 0.5
      else 0.0
    end`
    const score = sql`(
      ${WEIGHT_COVERAGE}::float8 * ${coverage}
      + ${WEIGHT_SIMILARITY}::float8
        * word_similarity(${normalizedQuery}, ${label})::float8
      + ${WEIGHT_EXACT}::float8 * ${exactBonus}::float8
      + ${WEIGHT_HEAD}::float8 * ${headMatch}::float8
    )`
    const named = sql`unaccent(lower(${products.productName})) = ${normalizedQuery}`
    // Judged on one label: words taken from several of them name nothing
    const complete = sql`coalesce((
      select bool_and(
        ${wordMatch(label)} >= ${SURE_WORD_SCORE}::float8
        -- A plural is the same word, however few trigrams "lit" and "lits" share
        or regexp_split_to_array(${label}, '[^a-z0-9]+')
          && array[t.token || 's', t.token || 'x', regexp_replace(t.token, '[sx]$', '')]
      ) from ${tokenSource}
      where t.required
    ), false)`
    // The other way round from `complete`: "vin" is only part of "verre à vin". A parenthesis
    // is a precision, and a slash separates two names.
    const whole = sql`exists (
      select 1
      from unnest(array_prepend(${products.productName}::text, ${products.aliases})) as raw,
        string_to_table(regexp_replace(raw, '\\([^)]*\\)', ' ', 'g'), '/') as segment
      where (
        select bool_and(exists (
          select 1 from ${tokenSource}
          where strict_word_similarity(word, t.token) >= ${SURE_WORD_SCORE}::float8
            or word in (t.token || 's', t.token || 'x', regexp_replace(t.token, '[sx]$', ''))
        ))
        from regexp_split_to_table(unaccent(lower(segment)), '[^a-z0-9]+') as word
        where length(word) >= ${MIN_TOKEN_LENGTH} and word not in ${[...STOP_WORDS]}
      )
    )`
    const bestLabel = sql`(
      select ${score} as score, ${exact} as exact,
        similarity(${normalizedQuery}, ${label}) as closeness, ${complete} as complete
      from (
        select unaccent(lower(raw)) as name
        from unnest(array_prepend(${products.productName}::text, ${products.aliases})) as raw
      ) as label
      where ${coverage} > 0
      order by exact desc, score desc, closeness desc
      limit 1
    ) as best`

    return (
      this.db
        .select({
          productID: products.productID,
          productName: products.productName,
          categoryID: products.categoryID,
          categoryName: categories.categoryName,
          nomenclatureCode: products.nomenclatureCode,
          score: sql<number>`round(best.score::numeric, 4)::float8`,
          named: sql<boolean>`${named}`,
          exact: sql<boolean>`best.exact`,
          complete: sql<boolean>`best.complete`,
          whole: sql<boolean>`${whole}`,
        })
        .from(products)
        .innerJoin(categories, eq(products.categoryID, categories.categoryID))
        .crossJoinLateral(bestLabel)
        .where(eq(products.available, true))
        // On equal scores the shorter label wins: "ipho" is an "iphone" before a "câble iphone"
        .orderBy(
          sql`${named} desc`,
          sql`best.exact desc`,
          sql`best.score desc`,
          sql`best.closeness desc`,
          products.productName,
        )
        .limit(limit)
    )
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
        // Seeded products share their creation date: without the ID, pages could overlap
        orderBy: (products, { desc }) => [desc(products.createdAt), desc(products.productID)],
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
