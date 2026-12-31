import { BaseCommand } from "@adonisjs/core/ace"
import type { CommandOptions } from "@adonisjs/core/types/ace"
import { db } from "#config/database"
import { invalidateTaxesCache } from "#services/GetProductTaxesService"
import { ReferenceDataService } from "#services/ReferenceDataService"

export default class DbSeed extends BaseCommand {
  static commandName = "db:seed"
  static description =
    "Remplit les tables vides : provenances, DOM, transporteurs, nomenclature, taux, catalogue"

  // The booted app provides the Redis client holding the cached rates
  static options: CommandOptions = { startApp: true }

  async run() {
    const filled = await new ReferenceDataService(db).seed(undefined, (warning) =>
      this.logger.warning(warning),
    )
    await invalidateTaxesCache()

    for (const [table, rows] of Object.entries(filled)) {
      this.logger.info(
        rows === null ? `${table} : déjà remplie, non modifiée` : `${table} : ${rows} lignes`,
      )
    }
    this.logger.success("Remplissage terminé")
  }
}
