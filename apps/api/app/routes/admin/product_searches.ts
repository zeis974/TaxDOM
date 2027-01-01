import type { HttpRouterService } from "@adonisjs/core/types"
import { controllers } from "#generated/controllers"

export default function registerProductSearchesRoutes(router: HttpRouterService) {
  router
    .resource("product-searches", controllers.ProductSearches)
    .apiOnly()
    .only(["index", "update", "destroy"])
}
