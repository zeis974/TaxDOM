import { db } from "#config/database"
import { categories, origins, products, taxes, territories } from "#database/schema"

/** Seeds one product with the category, origin and territory it restricts from deletion. */
export async function seedProduct() {
  const [tax] = await db.insert(taxes).values({ tva: "8.50", om: "2.00", omr: "1.50" }).returning()
  const [category] = await db
    .insert(categories)
    .values({ categoryName: "ELECTRONIQUE", taxID: tax.taxID })
    .returning()
  const [origin] = await db.insert(origins).values({ originName: "FRANCE", isEU: true }).returning()
  const [territory] = await db.insert(territories).values({ territoryName: "REUNION" }).returning()

  const [product] = await db
    .insert(products)
    .values({
      productName: "ROUTEUR WIFI",
      categoryID: category.categoryID,
      originID: origin.originID,
      territoryID: territory.territoryID,
    })
    .returning()

  return product
}
