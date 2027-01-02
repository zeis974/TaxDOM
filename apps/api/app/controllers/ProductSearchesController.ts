import type { HttpContext } from "@adonisjs/core/http"

import { db } from "#config/database"
import { assertUuidParam } from "#lib/uuid_param"
import { ProductSearchService } from "#services/ProductSearchService"
import {
  ChooseProductValidator,
  DecideProductSearchValidator,
  ListProductSearchesValidator,
} from "#validators/ProductSearchValidator"

const INVALID_ID = "ID de recherche invalide"

export default class ProductSearchesController {
  private searches = new ProductSearchService(db)

  async index({ request }: HttpContext) {
    const { decided, page } = await request.validateUsing(ListProductSearchesValidator)
    return await this.searches.findAll({ isDecided: decided ?? false, page })
  }

  async update({ params, request }: HttpContext) {
    const searchID = assertUuidParam(params.id, INVALID_ID)
    await this.searches.decide(searchID, await request.validateUsing(DecideProductSearchValidator))
    return { message: "Recherche mise à jour" }
  }

  async destroy({ params }: HttpContext) {
    await this.searches.delete(assertUuidParam(params.id, INVALID_ID))
    return { message: "Recherche supprimée" }
  }

  /** Public: the choice a visitor made among the products offered. */
  async choose({ request, response }: HttpContext) {
    const { searchID, choice } = await request.validateUsing(ChooseProductValidator)
    await this.searches.choose(searchID, choice)
    return response.noContent()
  }
}
