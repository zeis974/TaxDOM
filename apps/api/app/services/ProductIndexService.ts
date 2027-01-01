import { readFileSync } from "node:fs"
import { gunzipSync } from "node:zlib"
import app from "@adonisjs/core/services/app"
import { eq, sql } from "drizzle-orm"
import type { NodePgDatabase } from "drizzle-orm/node-postgres"

import type * as schema from "#database/schema"
import { productSearches } from "#database/schema"
import {
  type Classification,
  type IndexEntry,
  ProductClassifier,
  searchKey,
} from "#lib/product_classifier"

type DB = NodePgDatabase<typeof schema>

/** Kept between requests: building it takes a fraction of a second. */
let loaded: { version: string; classifier: ProductClassifier } | undefined

function readFile(): IndexEntry[] {
  const file = readFileSync(app.makePath("database/seeds/product_index.jsonl.gz"))
  const lines = gunzipSync(file).toString().split("\n")
  return lines.map((line) => JSON.parse(line))
}

/**
 * Finds what the catalogue does not know: the committed index of product names, rebuilt with
 * `python3 tools/build_product_index.py`, plus the searches an administrator confirmed.
 */
export class ProductIndexService {
  constructor(private db: DB) {}

  async classify(query: string): Promise<Classification[]> {
    return (await this.getClassifier()).classify(query)
  }

  /** Rebuilt as soon as a decision changes, whichever process took it. */
  async getClassifier(): Promise<ProductClassifier> {
    const version = await this.findVersion()
    if (loaded?.version !== version) {
      const learned = await this.findLearned()
      const replaced = new Set(learned.map(({ name }) => searchKey(name)))
      const known = readFile().filter(({ name }) => !replaced.has(searchKey(name)))
      loaded = { version, classifier: new ProductClassifier([...learned, ...known]) }
    }
    return loaded.classifier
  }

  private async findVersion(): Promise<string> {
    const [{ version }] = await this.db
      .select({ version: sql<string>`concat(count(*), '/', max(${productSearches.decidedAt}))` })
      .from(productSearches)
      .where(eq(productSearches.status, "validated"))
    return version
  }

  private async findLearned(): Promise<IndexEntry[]> {
    const rows = await this.db
      .select({ name: productSearches.text, codes: productSearches.codes })
      .from(productSearches)
      .where(eq(productSearches.status, "validated"))
    return rows.map((row) => ({ ...row, source: "learned" }))
  }
}
