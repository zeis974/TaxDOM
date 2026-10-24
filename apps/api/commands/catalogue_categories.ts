import { BaseCommand } from "@adonisjs/core/ace"
import { db } from "#config/database"
import { CatalogueCategoriesService } from "#services/CatalogueCategoriesService"

export default class CatalogueCategories extends BaseCommand {
  static commandName = "catalogue:categories"
  static description =
    "Range les produits du catalogue par catégorie et leur attribue un code de nomenclature"

  async run() {
    const service = new CatalogueCategoriesService(db)

    try {
      const result = await service.apply(service.readSeed())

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
