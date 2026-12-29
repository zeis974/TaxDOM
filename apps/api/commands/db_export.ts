import { BaseCommand } from "@adonisjs/core/ace"
import type { CommandOptions } from "@adonisjs/core/types/ace"
import { db } from "#config/database"
import { ReferenceDataService } from "#services/ReferenceDataService"

export default class DbExport extends BaseCommand {
  static commandName = "db:export"
  static description =
    "Enregistre les données de référence dans database/seeds, à committer pour db:seed"
  static options: CommandOptions = { startApp: true }

  async run() {
    for (const [table, rows] of Object.entries(await new ReferenceDataService(db).export())) {
      this.logger.info(`${table} : ${rows} lignes`)
    }
    this.logger.success("Données de référence exportées")
  }
}
