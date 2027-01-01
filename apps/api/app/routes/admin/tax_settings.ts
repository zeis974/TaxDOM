import type { HttpRouterService } from "@adonisjs/core/types"
import { controllers } from "#generated/controllers"

export default function registerTaxSettingsRoutes(router: HttpRouterService) {
  router.resource("tax-settings", controllers.TaxSettings).apiOnly().only(["index", "update"])
}
