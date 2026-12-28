import vine from "@vinejs/vine"

export const ResolveProductTaxesValidator = vine.create(
  vine.object({
    name: vine.string().trim().minLength(2).maxLength(200),
    origin: vine.string().trim().maxLength(255),
    territory: vine.string().trim().maxLength(255),
  }),
)
