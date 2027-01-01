import type { TaxSetting, TaxSettings } from "@taxdom/types"
import type { NodePgDatabase } from "drizzle-orm/node-postgres"

import type * as schema from "#database/schema"
import { taxSettings } from "#database/schema"
import { InternalServerError, NotFoundError } from "#exceptions/ServiceErrors"

type DB = NodePgDatabase<typeof schema>

/** In the order the dashboard lists them. */
const KEYS: (keyof TaxSettings)[] = [
  "purchaseExemption",
  "euGiftExemption",
  "nonEuGiftExemption",
  "lowValueLimit",
  "lowValueDuty",
]

/** Thresholds and flat amounts the estimate depends on. */
export class TaxSettingsService {
  constructor(private db: DB) {}

  async findAll(): Promise<TaxSetting[]> {
    const rows = await this.db.select().from(taxSettings)
    const amounts = new Map(rows.map(({ key, amount }) => [key, amount]))
    return KEYS.map((key) => ({ key, amount: amounts.get(key) ?? null }))
  }

  /**
   * Returns the amounts the caller reads. Fails when one of them is missing: a default would pass
   * off a guess as the law.
   */
  async load<Key extends keyof TaxSettings>(required: Key[]): Promise<Pick<TaxSettings, Key>> {
    const settings = (await this.findAll()).filter(({ key }) => required.includes(key as Key))
    const missing = settings.filter(({ amount }) => amount === null)
    if (missing.length > 0) {
      const keys = missing.map(({ key }) => key).join(", ")
      throw new InternalServerError(`Seuils ou forfaits absents de la base : ${keys}`)
    }
    return Object.fromEntries(settings.map(({ key, amount }) => [key, amount])) as Pick<
      TaxSettings,
      Key
    >
  }

  async update(name: string, amount: number): Promise<void> {
    const key = KEYS.find((known) => known === name)
    if (!key) throw new NotFoundError("Seuil ou forfait introuvable")

    await this.db
      .insert(taxSettings)
      .values({ key, amount })
      .onConflictDoUpdate({ target: taxSettings.key, set: { amount } })
  }
}
