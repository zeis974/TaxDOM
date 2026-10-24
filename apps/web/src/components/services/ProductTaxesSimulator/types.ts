import { z } from "zod"

export const TaxSimulatorFormSchema = z.object({
  origin: z.string().min(1, "Origine requise"),
  query: z.string().min(1, "Produit requis"),
  territory: z.string().min(1, "Territoire requis"),
  "cf-turnstile-response": z.string().min(1, "Captcha manquant"),
})

export type TaxSimulatorFormLabel = keyof z.infer<typeof TaxSimulatorFormSchema>
