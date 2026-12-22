import { inject } from "@adonisjs/core"
import type { HttpContext } from "@adonisjs/core/http"
import { assertUuidParam } from "#lib/uuid_param"
import { TransporterService } from "#services/TransporterService"
import {
  CreateTransporterValidator,
  UpdateTransporterValidator,
} from "#validators/TransporterValidator"

@inject()
export default class TransportersController {
  constructor(private transporterService: TransporterService) {}

  async count() {
    return await this.transporterService.count()
  }

  async list() {
    return await this.transporterService.findPublicList()
  }

  async index() {
    return await this.transporterService.findAll()
  }

  async show({ params }: HttpContext) {
    const transporterId = assertUuidParam(params.id, "ID du transporteur invalide")
    return await this.transporterService.findById(transporterId)
  }

  async store({ request, response }: HttpContext) {
    const payload = await request.validateUsing(CreateTransporterValidator)
    const transporter = await this.transporterService.create(payload)
    return response.status(201).json({ message: "Transporteur créé avec succès", transporter })
  }

  async update({ params, request }: HttpContext) {
    const transporterId = assertUuidParam(params.id, "ID du transporteur invalide")
    const payload = await request.validateUsing(UpdateTransporterValidator)
    const transporter = await this.transporterService.update(transporterId, payload)
    return { message: "Transporteur mis à jour", transporter }
  }

  async destroy({ params }: HttpContext) {
    const transporterId = assertUuidParam(params.id, "ID du transporteur invalide")
    await this.transporterService.delete(transporterId)
    return { message: "Transporteur supprimé" }
  }
}
