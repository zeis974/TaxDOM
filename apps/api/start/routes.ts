/*
|--------------------------------------------------------------------------
| Routes file
|--------------------------------------------------------------------------
|
| The routes file is used for defining the HTTP routes.
|
*/

import router from "@adonisjs/core/services/router"
import registerAdminCategories from "#routes/admin/categories"
import registerAdminCustomsNomenclatures from "#routes/admin/customs_nomenclatures"
import registerAdminOrigins from "#routes/admin/origins"
import registerAdminProductSearches from "#routes/admin/product_searches"
import registerAdminProducts from "#routes/admin/products"
import registerAdminTaxSettings from "#routes/admin/tax_settings"
import registerAdminTerritories from "#routes/admin/territories"
import registerAdminTransporters from "#routes/admin/transporters"
import registerPublicOrigins from "#routes/public/origins"
import registerPublicProducts from "#routes/public/products"
import registerPublicSimulator from "#routes/public/simulator"
import registerPublicTerritories from "#routes/public/territories"
import registerPublicTransporters from "#routes/public/transporters"
import { middleware } from "#start/kernel"

// ─── Public routes ───────────────────────────────────────
router
  .group(() => {
    registerPublicOrigins(router)
    registerPublicProducts(router)
    registerPublicSimulator(router)
    registerPublicTerritories(router)
    registerPublicTransporters(router)
  })
  .use(middleware.apiKey())
  .prefix("/v1/public")

// ─── Admin routes ────────────────────────────────────────
router
  .group(() => {
    registerAdminCategories(router)
    registerAdminCustomsNomenclatures(router)
    registerAdminOrigins(router)
    registerAdminProducts(router)
    registerAdminProductSearches(router)
    registerAdminTaxSettings(router)
    registerAdminTerritories(router)
    registerAdminTransporters(router)
  })
  .use([middleware.auth()])
  .prefix("/v1/admin")

// ─── Health check ────────────────────────────────────────
// Liveness only: a database probe here would restart-loop the container
// whenever Postgres is down.
router.get("/health", () => ({ status: "ok" }))
