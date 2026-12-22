import { test } from "@japa/runner"

import { db } from "#config/database"
import { categories, origins, products, taxes, territories } from "#database/schema"
import { ProductService } from "#services/ProductService"
import { truncateDatabase } from "#tests/helpers/database"

async function seedProduct() {
  const [tax] = await db.insert(taxes).values({ tva: "8.50", om: "2.00", omr: "1.50" }).returning()
  const [category] = await db
    .insert(categories)
    .values({ categoryName: "ELECTRONIQUE", taxID: tax.taxID })
    .returning()
  const [origin] = await db.insert(origins).values({ originName: "FRANCE", isEU: true }).returning()
  const [territory] = await db.insert(territories).values({ territoryName: "REUNION" }).returning()

  const relations = {
    categoryID: category.categoryID,
    originID: origin.originID,
    territoryID: territory.territoryID,
  }
  const [product] = await db
    .insert(products)
    .values({ productName: "SMARTPHONE", nomenclatureCode: "8517130000", ...relations })
    .returning()

  return { productID: product.productID, relations }
}

test.group("Product update", (group) => {
  group.each.setup(() => truncateDatabase())

  test("keeps the hs code when the update omits it", async ({ assert }) => {
    const { productID, relations } = await seedProduct()

    await new ProductService(db).update(productID, { productName: "TELEPHONE", ...relations })

    const [product] = await db.select().from(products)
    assert.equal(product.productName, "TELEPHONE")
    assert.equal(product.nomenclatureCode, "8517130000")
  })

  test("replaces the hs code when the update sends one", async ({ assert }) => {
    const { productID, relations } = await seedProduct()

    await new ProductService(db).update(productID, {
      productName: "SMARTPHONE",
      nomenclatureCode: "8517140000",
      ...relations,
    })

    const [product] = await db.select().from(products)
    assert.equal(product.nomenclatureCode, "8517140000")
  })
})
