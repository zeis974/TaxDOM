import { BaseCommand, flags } from "@adonisjs/core/ace"
import type { CommandOptions } from "@adonisjs/core/types/ace"
import { db } from "#config/database"
import { invalidateTaxesCache } from "#services/GetProductTaxesService"
import { RitaRatesService } from "#services/RitaRatesService"

export default class RitaRates extends BaseCommand {
  static commandName = "rita:rates"
  static description = "Importe les taux OM/OMR/TVA par DOM depuis les exports RITA"

  // The booted app provides the Redis client holding the cached rates
  static options: CommandOptions = { startApp: true }

  @flags.boolean({ description: "Supprime les mesures absentes du dernier crawl" })
  declare prune: boolean

  async run() {
    const service = new RitaRatesService(db)

    try {
      const result = await service.import({ prune: this.prune })
      await invalidateTaxesCache()

      this.logger.success(
        `${result.rows} mesures importées depuis ${result.files} fichiers — ` +
          `${result.inserted} nouvelles, ${result.changed.length} taux modifiés, ${result.pruned} supprimées`,
      )

      for (const change of result.changed) {
        this.logger.info(
          `  ${change.measureID} ${change.territory} : ${change.before} → ${change.after}`,
        )
      }
    } catch (error) {
      this.logger.error(error instanceof Error ? error.message : String(error))
      this.exitCode = 1
    }
  }
}
