import { inject } from "@adonisjs/core"
import type { HttpContext } from "@adonisjs/core/http"
import logger from "@adonisjs/core/services/logger"
import { assertUuidParam } from "#lib/uuid_param"
import { TransporterRulesService } from "#services/TransporterRulesService"
import {
  saveAllValidator,
  saveFlowValidator,
  saveRulesValidator,
} from "#validators/TransporterRulesValidator"

const INVALID_ID_MESSAGE = "ID du transporteur invalide"

@inject()
export default class TransporterRulesController {
  constructor(private transporterRulesService: TransporterRulesService) {}

  async show({ params }: HttpContext) {
    const transporterId = assertUuidParam(params.transporterId, INVALID_ID_MESSAGE)
    const result = await this.transporterRulesService.findByTransporterId(transporterId)
    return result
  }

  async saveFlow({ params, request }: HttpContext) {
    const transporterId = assertUuidParam(params.transporterId, INVALID_ID_MESSAGE)
    const parsed = await request.validateUsing(saveFlowValidator)
    await this.transporterRulesService.saveFlow(transporterId, parsed.nodes, parsed.edges)
    logger.info({ transporterId }, "[DASHBOARD]: Saved transporter flow")
    return { message: "Flow sauvegardé avec succès" }
  }

  async saveRules({ params, request }: HttpContext) {
    const transporterId = assertUuidParam(params.transporterId, INVALID_ID_MESSAGE)
    const parsed = await request.validateUsing(saveRulesValidator)
    await this.transporterRulesService.saveRules(transporterId, parsed.rules)
    logger.info({ transporterId }, "[DASHBOARD]: Saved transporter rules")
    return { message: "Règles sauvegardées avec succès" }
  }

  async saveAll({ params, request }: HttpContext) {
    const transporterId = assertUuidParam(params.transporterId, INVALID_ID_MESSAGE)
    const parsed = await request.validateUsing(saveAllValidator)
    await this.transporterRulesService.saveAll(
      transporterId,
      parsed.nodes,
      parsed.edges,
      parsed.rules,
    )
    logger.info({ transporterId }, "[DASHBOARD]: Saved transporter flow and rules")
    return { message: "Flow et règles sauvegardés avec succès" }
  }
}
