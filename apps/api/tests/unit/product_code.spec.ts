import { test } from "@japa/runner"

import { UpdateCategoryValidator } from "#validators/CategoryValidator"
import { CreateProductValidator, UpdateProductValidator } from "#validators/CreateProductValidator"

const product = { productName: "SMARTPHONE", categoryID: "0b8f6a52-3c1e-4d7a-9f2b-5a6c7d8e9f01" }

test.group("Product customs code", () => {
  test("only accepts a full code on a product", async ({ assert }) => {
    for (const validator of [CreateProductValidator, UpdateProductValidator]) {
      await assert.rejects(() => validator.validate({ ...product, nomenclatureCode: "8517" }))
      await assert.doesNotReject(() =>
        validator.validate({ ...product, nomenclatureCode: "8517130000" }),
      )
      await assert.doesNotReject(() => validator.validate(product))
    }
  })

  test("still accepts a code prefix on a category", async ({ assert }) => {
    await assert.doesNotReject(() =>
      UpdateCategoryValidator.validate({ categoryName: "Téléphonie", nomenclatureCode: "8517" }),
    )
  })
})
