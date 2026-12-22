import vine from "@vinejs/vine"

export const CalculateParcelTaxeValidator = vine.create(
  vine.object({
    customer: vine.enum(["Oui", "Non"]),
    deliveryPrice: vine.number().min(0).max(100_000),
    origin: vine.string().trim().minLength(1).maxLength(100),
    products: vine
      .array(
        vine.object({
          // Catalogue names include spaces, accents and punctuation.
          name: vine.string().trim().minLength(1).maxLength(255),
          price: vine.number().positive().max(1_000_000),
        }),
      )
      .minLength(1)
      .maxLength(50),
    territory: vine.string().trim().minLength(1).maxLength(100),
    transporter: vine.string().trim().minLength(1).maxLength(100),
  }),
)
