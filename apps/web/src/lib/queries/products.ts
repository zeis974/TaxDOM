import type { SelectOption } from "@taxdom/types"
import { TuyauHTTPError } from "@tuyau/core/client"
import { apiClient } from "../api/api-client"

// Visitors have a daily search quota: never send the same query twice
const cache = new Map<string, SelectOption[]>()

export async function searchProducts(query: string): Promise<SelectOption[]> {
  const key = query.trim().toLowerCase()
  const cached = cache.get(key)
  if (cached) return cached

  try {
    const res = await apiClient.api.searchProducts({
      query: { name: query },
      // A retried 429 would wait for Retry-After, up to a day, with the spinner on
      retry: 0,
    })

    if (!res?.success || !Array.isArray(res.data)) return []

    const options = res.data.map((item) => ({
      name: item.name,
      value: item.name,
    }))
    cache.set(key, options)
    return options
  } catch (error) {
    // The message is shown next to the field label
    const isRateLimited = error instanceof TuyauHTTPError && error.status === 429
    throw new Error(
      isRateLimited ? "Trop de recherches, réessayez plus tard" : "Recherche indisponible",
    )
  }
}
