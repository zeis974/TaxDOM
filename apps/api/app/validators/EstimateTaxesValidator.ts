import vine from "@vinejs/vine"

export const EstimateTaxesValidator = vine.create(
  vine.object({
    items: vine
      .array(
        vine.object({
          name: vine
            .string()
            .trim()
            .minLength(1)
            .maxLength(255)
            .optional()
            .requiredIfMissing("nomenclatureCode"),
          nomenclatureCode: vine
            .string()
            .regex(/^\d{10}$/)
            .optional(),
          price: vine.number().min(0.01).max(1_000_000),
        }),
      )
      .minLength(1)
      .maxLength(50),
    deliveryPrice: vine.number().min(0).max(100_000),
    origin: vine.string().trim().minLength(1).maxLength(100),
    territory: vine.string().trim().minLength(1).maxLength(100),
    isGift: vine.boolean(),
    carrier: vine.string().trim().minLength(1).maxLength(255).optional(),
  }),
)
