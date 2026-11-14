import vine from "@vinejs/vine"

export const ProductsIndexValidator = vine.create({
  page: vine.number().withoutDecimals().min(1).optional(),
  limit: vine.number().withoutDecimals().min(1).max(100).optional(),
})
