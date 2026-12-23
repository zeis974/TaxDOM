import logger from "@adonisjs/core/services/logger"
import redis from "@adonisjs/redis/services/main"
import type { ProductTaxesSimulatorResult } from "@taxdom/types"
import { and, eq, sql } from "drizzle-orm"
import type { NodePgDatabase } from "drizzle-orm/node-postgres"

import type * as schema from "#database/schema"
import { categories, origins, products, taxes, territories } from "#database/schema"
import { NotFoundError } from "#exceptions/ServiceErrors"
import { type ResolvedTaxes, RitaTaxResolverService } from "#services/RitaTaxResolverService"

type DB = NodePgDatabase<typeof schema>

const CACHE_TTL_SECONDS = 3600
// Bumped when the resolution changes so stale results are not served for an hour.
const CACHE_VERSION = "v3"

const CACHE_KEY_PREFIXES = ["product_taxes:", "category_taxes:"] as const

/**
 * Drops every cached rate. Called whenever a category, product, origin or
 * territory changes, so dashboard edits are visible on the next request instead
 * of after the TTL.
 * Failures only warn: the stale entry will expire on its own.
 */
export async function invalidateTaxesCache(): Promise<void> {
  try {
    for (const prefix of CACHE_KEY_PREFIXES) {
      let cursor = "0"
      do {
        const [nextCursor, keys] = await redis.scan(cursor, "MATCH", `${prefix}*`, "COUNT", 100)
        cursor = nextCursor
        if (keys.length > 0) {
          await redis.del(...keys)
        }
      } while (cursor !== "0")
    }
  } catch (err) {
    logger.warn("Failed to invalidate product taxes cache: %O", err)
  }
}

export type ProductTaxesInput = {
  product: string
  origin: string
  territory: string
}

export type CategoryTaxesInput = {
  categoryID: string
  /** Code of the exact product being priced, preferred over the category's. */
  nomenclatureCode?: string | null
  label: string
  origin: string
  territory: string
}

export class GetProductTaxesService {
  constructor(private db: DB) {}

  async getTaxesForProduct(input: ProductTaxesInput): Promise<ProductTaxesSimulatorResult> {
    const productName = input.product.toUpperCase()
    const originName = input.origin.toUpperCase()
    const territoryName = input.territory.toUpperCase()

    const cacheKey = `product_taxes:${CACHE_VERSION}:${productName}:${originName}:${territoryName}`

    let cached: string | null = null
    try {
      cached = await redis.get(cacheKey)
    } catch (err) {
      logger.warn("Redis read failed, proceeding without cache: %O", err)
    }
    if (cached) {
      return JSON.parse(cached) as ProductTaxesSimulatorResult
    }

    const [row] = await this.db
      .select({
        tva: taxes.tva,
        om: taxes.om,
        omr: taxes.omr,
        productCode: products.nomenclatureCode,
        categoryCode: categories.nomenclatureCode,
      })
      .from(products)
      .innerJoin(categories, eq(products.categoryID, categories.categoryID))
      .innerJoin(taxes, eq(categories.taxID, taxes.taxID))
      .innerJoin(origins, eq(products.originID, origins.originID))
      .innerJoin(territories, eq(products.territoryID, territories.territoryID))
      .where(
        and(
          sql`upper(${products.productName}) = ${productName}`,
          eq(origins.originName, originName),
          eq(origins.available, true),
          eq(territories.territoryName, territoryName),
          eq(territories.available, true),
          eq(products.available, true),
        ),
      )
      .limit(1)

    if (!row) {
      logger.warn(
        "[PRODUCT TAX MISS] product=%s origin=%s territory=%s",
        productName,
        originName,
        territoryName,
      )

      const [originRow, territoryRow] = await Promise.all([
        this.db.query.origins.findFirst({
          where: and(eq(origins.originName, originName), eq(origins.available, true)),
          columns: { originID: true },
        }),
        this.db.query.territories.findFirst({
          where: and(eq(territories.territoryName, territoryName), eq(territories.available, true)),
          columns: { territoryID: true },
        }),
      ])

      if (!originRow) {
        throw new NotFoundError("Origin not found")
      }
      if (!territoryRow) {
        throw new NotFoundError("Territory not found")
      }

      throw new NotFoundError(`No tax found for product "${productName}"`)
    }

    logger.info(
      "Resolved taxes for product=%s origin=%s territory=%s",
      productName,
      originName,
      territoryName,
    )

    const result: ProductTaxesSimulatorResult = {
      product: productName,
      taxes: await this.resolveTaxes(row.productCode ?? row.categoryCode, territoryName, row),
    }

    try {
      await redis.setex(cacheKey, CACHE_TTL_SECONDS, JSON.stringify(result))
    } catch (err) {
      logger.warn("Failed to cache product taxes: %O", err)
    }

    return result
  }

  /**
   * RITA rates of `code` in the territory, falling back to the category's `taxes`
   * row when there is no code or RITA lacks one of the three rates.
   */
  private async resolveTaxes(
    code: string | null,
    territoryName: string,
    fallback: { tva: string; om: string; omr: string },
  ): Promise<ResolvedTaxes> {
    const resolved = code
      ? await new RitaTaxResolverService(this.db).resolve(code, territoryName)
      : null
    if (resolved) return resolved

    logger.warn("[RITA TAX MISS] code=%s territory=%s, using category taxes", code, territoryName)
    return { tva: Number(fallback.tva), om: Number(fallback.om), omr: Number(fallback.omr) }
  }

  /**
   * Resolves taxes from a category rather than a product row, through the given
   * product code or the category's representative one. Origin only gates
   * availability. Used by the unified resolver when the input maps to a category,
   * or to a product with no row for this origin and territory.
   */
  async getTaxesForCategory(input: CategoryTaxesInput): Promise<ProductTaxesSimulatorResult> {
    const originName = input.origin.toUpperCase()
    const territoryName = input.territory.toUpperCase()

    const cacheKey = `category_taxes:${CACHE_VERSION}:${input.categoryID}:${input.nomenclatureCode ?? ""}:${originName}:${territoryName}`

    let cached: string | null = null
    try {
      cached = await redis.get(cacheKey)
    } catch (err) {
      logger.warn("Redis read failed, proceeding without cache: %O", err)
    }
    if (cached) {
      const parsed = JSON.parse(cached) as ProductTaxesSimulatorResult
      return { ...parsed, product: input.label }
    }

    const [originRow, territoryRow] = await Promise.all([
      this.db.query.origins.findFirst({
        where: and(eq(origins.originName, originName), eq(origins.available, true)),
        columns: { originID: true },
      }),
      this.db.query.territories.findFirst({
        where: and(eq(territories.territoryName, territoryName), eq(territories.available, true)),
        columns: { territoryID: true },
      }),
    ])

    if (!originRow) {
      throw new NotFoundError("Origin not found")
    }
    if (!territoryRow) {
      throw new NotFoundError("Territory not found")
    }

    const [row] = await this.db
      .select({
        tva: taxes.tva,
        om: taxes.om,
        omr: taxes.omr,
        categoryCode: categories.nomenclatureCode,
      })
      .from(categories)
      .innerJoin(taxes, eq(categories.taxID, taxes.taxID))
      .where(eq(categories.categoryID, input.categoryID))
      .limit(1)

    if (!row) {
      throw new NotFoundError(`No tax found for category "${input.label}"`)
    }

    const result: ProductTaxesSimulatorResult = {
      product: input.label,
      taxes: await this.resolveTaxes(
        input.nomenclatureCode ?? row.categoryCode,
        territoryName,
        row,
      ),
    }

    try {
      await redis.setex(cacheKey, CACHE_TTL_SECONDS, JSON.stringify(result))
    } catch (err) {
      logger.warn("Failed to cache category taxes: %O", err)
    }

    return result
  }
}
