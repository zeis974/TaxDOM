import type { HttpRouterService } from "@adonisjs/core/types"
import { controllers } from "#generated/controllers"
import {
  chooseProductThrottle,
  getProductsTaxesThrottle,
  resolveProductDailyThrottle,
  resolveProductThrottle,
  searchProductsDailyThrottle,
  searchProductsThrottle,
} from "#start/limiter"

export default function registerPublicProductsRoutes(router: HttpRouterService) {
  const SearchProductsController = controllers.SearchProducts
  const GetProductTaxesController = controllers.GetProductTaxes
  const ResolveProductTaxesController = controllers.ResolveProductTaxes

  router
    .get("/products/search", [SearchProductsController, "handle"])
    .use([searchProductsThrottle, searchProductsDailyThrottle])
  router
    .post("/products/taxes", [GetProductTaxesController, "handle"])
    .use([getProductsTaxesThrottle])
  router
    .post("/products/resolve", [ResolveProductTaxesController, "handle"])
    .use([resolveProductThrottle, resolveProductDailyThrottle])
  router
    .post("/products/choices", [controllers.ProductSearches, "choose"])
    .use([chooseProductThrottle])
}
