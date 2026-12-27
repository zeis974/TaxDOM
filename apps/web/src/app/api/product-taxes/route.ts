import { TaxSimulatorFormSchema } from "@/components/services/ProductTaxesSimulator/types"
import { apiErrorResponse } from "@/lib/api/api-error"
import { apiClient } from "@/lib/api/api-server"
import { clientIpHeaders } from "@/lib/api/client-ip"

const verifyEndpoint = "https://challenges.cloudflare.com/turnstile/v0/siteverify"
const secret = process.env.NEXT_TURNSTILE_SECRET_KEY as string

async function isValidCaptcha(token: string) {
  const response = await fetch(verifyEndpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ secret, response: token }),
  })

  if (!response.ok) {
    throw new Error(`Turnstile verification failed: ${response.status}`)
  }

  const result = await response.json()
  return Boolean(result.success)
}

export async function POST(request: Request) {
  try {
    const formData = await request.formData()

    const raw = {
      query: formData.get("query") as string,
      origin: formData.get("origin") as string,
      territory: formData.get("territory") as string,
      "cf-turnstile-response": formData.get("cf-turnstile-response") as string,
    }

    if (!raw.query || !raw.origin || !raw.territory || !raw["cf-turnstile-response"]) {
      return Response.json({ error: "Missing required fields" }, { status: 400 })
    }

    const parsed = TaxSimulatorFormSchema.parse(raw)
    const name = parsed.query.trim()

    // Same bounds as the API validator
    if (name.length < 2 || name.length > 200) {
      return Response.json(
        { error: "Le nom du produit doit contenir entre 2 et 200 caractères" },
        { status: 400 },
      )
    }

    if (!(await isValidCaptcha(parsed["cf-turnstile-response"]))) {
      return Response.json(
        { error: "Captcha invalide ou expiré, veuillez réessayer" },
        { status: 400 },
      )
    }

    const res = await apiClient.api.resolveProductTaxes({
      body: {
        name,
        origin: parsed.origin,
        territory: parsed.territory,
      },
      headers: clientIpHeaders(request.headers),
    })

    return Response.json(res)
  } catch (e) {
    return apiErrorResponse(e, "product-taxes", "Failed to resolve taxes")
  }
}
