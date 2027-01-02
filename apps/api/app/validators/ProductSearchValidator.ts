import vine from "@vinejs/vine"

export const ListProductSearchesValidator = vine.create(
  vine.object({
    decided: vine.boolean().optional(),
    page: vine.number().withoutDecimals().min(1).max(10_000).optional(),
  }),
)

export const DecideProductSearchValidator = vine.create(
  vine.object({
    status: vine.enum(["pending", "validated", "ignored"]),
    codes: vine
      .array(vine.string().regex(/^\d{4,10}$/))
      .maxLength(5)
      .optional(),
  }),
)

export const ChooseProductValidator = vine.create(
  vine.object({
    searchID: vine.string().uuid(),
    choice: vine.string().minLength(1).maxLength(255),
  }),
)
