import { z } from "zod"

// Same bounds as the API validators
export const NAME_LENGTH_MESSAGE = "Entre 2 et 200 caractères"

export const TaxSimulatorFormSchema = z.object({
  origin: z.string().min(1, "Origine requise"),
  query: z
    .string()
    .trim()
    .min(1, { error: "Produit requis", abort: true })
    .min(2, NAME_LENGTH_MESSAGE)
    .max(200, NAME_LENGTH_MESSAGE),
  territory: z.string().min(1, "Territoire requis"),
  "cf-turnstile-response": z.string().min(1, "Captcha manquant"),
})

export type TaxSimulatorFormLabel = keyof z.infer<typeof TaxSimulatorFormSchema>
