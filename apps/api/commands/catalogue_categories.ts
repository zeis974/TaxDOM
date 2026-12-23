import { BaseCommand } from "@adonisjs/core/ace"
import type { CommandOptions } from "@adonisjs/core/types/ace"
import { db } from "#config/database"
import { CatalogueCategoriesService } from "#services/CatalogueCategoriesService"
import { invalidateTaxesCache } from "#services/GetProductTaxesService"

export default class CatalogueCategories extends BaseCommand {
  static commandName = "catalogue:categories"
  static description =
    "Range les produits du catalogue par catégorie et leur attribue un code de nomenclature"

  // The booted app provides the Redis client holding the cached rates
  static options: CommandOptions = { startApp: true }

  async run() {
    const service = new CatalogueCategoriesService(db)

    try {
      const result = await service.apply(service.readSeed())
      await invalidateTaxesCache()

      this.logger.success(
        `${result.productsUpdated} produits classés, ` +
          `${result.categoriesCreated.length} catégories créées`,
      )
      for (const name of result.categoriesCreated) {
        this.logger.info(`  + ${name}`)
      }
      for (const name of result.unmatchedProducts) {
        this.logger.warning(`  produit absent du catalogue : ${name}`)
      }
    } catch (error) {
      this.logger.error(error instanceof Error ? error.message : String(error))
      this.exitCode = 1
    }
  }
}
