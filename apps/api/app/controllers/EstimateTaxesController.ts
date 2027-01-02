import type { HttpContext } from "@adonisjs/core/http"

import { db } from "#config/database"
import { TaxEstimateService } from "#services/TaxEstimateService"
import { EstimateTaxesValidator } from "#validators/EstimateTaxesValidator"

/** What a purchase or a gift will cost on arrival in a DOM, with the details behind it. */
export default class EstimateTaxesController {
  async handle({ request }: HttpContext) {
    const payload = await request.validateUsing(EstimateTaxesValidator)
    return new TaxEstimateService(db).estimate(payload)
  }
}
