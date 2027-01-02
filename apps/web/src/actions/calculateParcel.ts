"use server"

import { createServerValidate, ServerValidateError } from "@tanstack/react-form-nextjs"
import { TuyauHTTPError } from "@tuyau/core/client"
import { headers } from "next/headers"
import { ZodError } from "zod"

import { validateTurnstileCaptcha } from "@/actions/validateTurnstileToken"
import { ParcelSimulatorSchema } from "@/components/services/ParcelSimulator/types"
import { apiClient } from "@/lib/api/api-server"
import { clientIpHeaders } from "@/lib/api/client-ip"
import { parcelFormOpts } from "@/shared/formOpts"

const serverValidate = createServerValidate({
  ...parcelFormOpts,
  onServerValidate: ({ value }) => {
    if (!value.products || value.products.length === 0) {
      return "Please add at least one product"
    }

    if (!value["cf-turnstile-response"]) {
      return "Please validate the captcha"
    }
  },
})

const toBoolean = (value: FormDataEntryValue | null) => value === "on" || value === "true"

export default async function calculateParcel(_prev: unknown, formData: FormData) {
  const raw = {
    customer: formData.get("customer") as string,
    deliveryPrice: formData.get("deliveryPrice") as string,
    origin: formData.get("origin") as string,
    territory: formData.get("territory") as string,
    transporter: formData.get("transporter") as string,
    "cf-turnstile-response": formData.get("cf-turnstile-response") as string,
    products: [] as { name: string; price: number }[],
    enterprise: toBoolean(formData.get("enterprise")),
    taxPaid: toBoolean(formData.get("taxPaid")),
  }

  formData.forEach((value, key) => {
    const productsMatch = key.match(/^products\[(\d+)\]\.(\w+)$/)
    if (productsMatch) {
      const index = Number.parseInt(productsMatch[1], 10)
      const field = productsMatch[2] as "name" | "price"
      raw.products[index] = raw.products[index] || { name: "", price: 0 }
      if (field === "price") {
        raw.products[index].price = Number(value)
      } else {
        raw.products[index][field] = value as string
      }
    }
  })

  try {
    await serverValidate(formData)

    const parsed = ParcelSimulatorSchema.parse(raw)
    const captcha = await validateTurnstileCaptcha(parsed["cf-turnstile-response"])
    if (!captcha.success) {
      return { apiError: "Captcha invalide" } as const
    }

    const res = await apiClient.api.calculateParcel({
      body: {
        customer: parsed.customer,
        deliveryPrice: parsed.deliveryPrice,
        origin: parsed.origin,
        products: parsed.products,
        territory: parsed.territory,
        transporter: parsed.transporter,
      },
      headers: clientIpHeaders(await headers()),
    })

    return res
  } catch (e) {
    if (e instanceof ServerValidateError) {
      return e.formState
    }

    // A thrown server action replaces the whole page with an error screen
    if (e instanceof ZodError) {
      return { apiError: "Les informations du colis sont invalides." } as const
    }

    if (e instanceof TuyauHTTPError) {
      const error = (e.response as { error?: { code?: string; message?: string } })?.error
      // Their messages name the products or the transporter concerned
      if (error?.code === "RATES_UNAVAILABLE" || error?.code === "CARRIER_FEE_UNAVAILABLE") {
        return { apiError: error.message } as const
      }
      if (e.status === 404) {
        return { apiError: "Un des produits est introuvable dans le catalogue." } as const
      }
      if (e.status === 422) {
        return { apiError: "Les informations du colis sont invalides." } as const
      }
      if (e.status === 429) {
        return { apiError: "Trop de requêtes, réessayez dans quelques minutes." } as const
      }
    }

    throw e
  }
}
