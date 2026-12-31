import vine from "@vinejs/vine"

export const UpdateTaxSettingValidator = vine.create(
  vine.object({
    amount: vine.number().min(0).max(1_000_000).decimal([0, 2]),
  }),
)
