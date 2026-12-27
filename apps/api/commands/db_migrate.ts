import { BaseCommand } from "@adonisjs/core/ace"
import type { CommandOptions } from "@adonisjs/core/types/ace"
import { migrate } from "drizzle-orm/node-postgres/migrator"
import { db } from "#config/database"

export default class DbMigrate extends BaseCommand {
  static commandName = "db:migrate"
  static description = "Applique les migrations en attente"
  // drizzle-kit is a dev dependency: this command also runs in the production image
  static options: CommandOptions = { startApp: true }

  async run() {
    await migrate(db, { migrationsFolder: this.app.makePath("database/migrations") })
    this.logger.success("Base à jour")
  }
}
