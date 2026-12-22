import { inject } from "@adonisjs/core"
import type { HttpContext } from "@adonisjs/core/http"

import { assertUuidParam } from "#lib/uuid_param"
import { TerritoryService } from "#services/TerritoryService"
import { createTerritoryValidator, updateTerritoryValidator } from "#validators/TerritoryValidator"

@inject()
export default class TerritoriesController {
  constructor(private territoryService: TerritoryService) {}

  async count() {
    return await this.territoryService.count()
  }

  async list() {
    return await this.territoryService.findPublicList()
  }

  async index() {
    return await this.territoryService.findAllWithProductCount()
  }

  async top() {
    return await this.territoryService.findTopByProductCount()
  }

  async show({ params }: HttpContext) {
    const territoryId = assertUuidParam(params.id, "ID de territoire invalide")
    return this.territoryService.findById(territoryId)
  }

  async store({ request, response }: HttpContext) {
    const validatedData = await request.validateUsing(createTerritoryValidator)
    const territory = await this.territoryService.create(validatedData)
    return response.status(201).json({ message: "Territoire créé avec succès", territory })
  }

  async update({ params, request, response }: HttpContext) {
    const territoryId = assertUuidParam(params.id, "ID de territoire invalide")
    const validatedData = await request.validateUsing(updateTerritoryValidator)
    const territory = await this.territoryService.update(territoryId, validatedData)
    return response.status(200).json({ message: "Territoire mis à jour", territory })
  }

  async destroy({ params, response }: HttpContext) {
    const territoryId = assertUuidParam(params.id, "ID de territoire invalide")
    await this.territoryService.delete(territoryId)
    return response.status(200).json({ message: "Territoire supprimé" })
  }
}
