import type { HttpContext } from "@adonisjs/core/http"
import logger from "@adonisjs/core/services/logger"

import { db } from "#config/database"
import { TaxSettingsService } from "#services/TaxSettingsService"
import { UpdateTaxSettingValidator } from "#validators/TaxSettingValidator"

export default class TaxSettingsController {
  private settings = new TaxSettingsService(db)

  async index() {
    return await this.settings.findAll()
  }

  async update({ params, request }: HttpContext) {
    const { amount } = await request.validateUsing(UpdateTaxSettingValidator)
    await this.settings.update(params.id, amount)
    logger.info({ key: params.id, amount }, "[DASHBOARD]: Updated tax setting")
    return { message: "Montant mis à jour" }
  }
}
