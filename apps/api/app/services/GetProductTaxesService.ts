import logger from "@adonisjs/core/services/logger"
import redis from "@adonisjs/redis/services/main"
import type { ProductTaxesSimulatorResult } from "@taxdom/types"
import { and, eq, sql } from "drizzle-orm"
import type { NodePgDatabase } from "drizzle-orm/node-postgres"

import type * as schema from "#database/schema"
import { categories, origins, products, taxes, territories } from "#database/schema"
import { NotFoundError, RatesUnavailableError } from "#exceptions/ServiceErrors"
import { type ResolvedTaxes, RitaTaxResolverService } from "#services/RitaTaxResolverService"
import { pricingCode } from "#services/RitaTaxRules"

type DB = NodePgDatabase<typeof schema>

const CACHE_TTL_SECONDS = 3600
// Bumped when the resolution changes so stale results are not served for an hour.
const CACHE_VERSION = "v5"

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

    await this.assertAvailable(originName, territoryName)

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
      .where(
        and(sql`upper(${products.productName}) = ${productName}`, eq(products.available, true)),
      )
      // Names are not unique: pick the same row as the parcel simulator.
      .orderBy(categories.categoryName, products.productID)
      .limit(1)

    if (!row) {
      logger.warn(
        "[PRODUCT TAX MISS] product=%s origin=%s territory=%s",
        productName,
        originName,
        territoryName,
      )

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
      taxes: await this.resolveTaxes(
        pricingCode(row.productCode, row.categoryCode),
        territoryName,
        row,
      ),
    }

    try {
      await redis.setex(cacheKey, CACHE_TTL_SECONDS, JSON.stringify(result))
    } catch (err) {
      logger.warn("Failed to cache product taxes: %O", err)
    }

    return result
  }

  /** Rates only depend on the product and the territory: the origin just has to be available. */
  async assertAvailable(originName: string, territoryName: string): Promise<{ isEU: boolean }> {
    const [originRow, territoryRow] = await Promise.all([
      this.db.query.origins.findFirst({
        where: and(eq(origins.originName, originName), eq(origins.available, true)),
        columns: { isEU: true },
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
    return { isEU: originRow.isEU }
  }

  /**
   * RITA rates of `code` in the territory. The category's `taxes` row only stands in when there
   * is no code: for a coded product it would pass off a guess as the official rate.
   */
  private async resolveTaxes(
    code: string | null,
    territoryName: string,
    fallback: { tva: string; om: string; omr: string },
  ): Promise<ResolvedTaxes> {
    if (!code) {
      return { tva: Number(fallback.tva), om: Number(fallback.om), omr: Number(fallback.omr) }
    }

    const resolved = await new RitaTaxResolverService(this.db).resolve(code, territoryName)
    if (resolved) return resolved

    logger.warn("[RITA TAX MISS] code=%s territory=%s", code, territoryName)
    throw new RatesUnavailableError()
  }

  /**
   * Resolves taxes through a category, with the given product code or the category's
   * representative one. Origin only gates availability. Used by the unified resolver,
   * which has already picked the product row.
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

    await this.assertAvailable(originName, territoryName)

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
        pricingCode(input.nomenclatureCode, row.categoryCode),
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
