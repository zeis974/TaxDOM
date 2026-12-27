/**
 * Turns a failed API call into the response sent to the browser. A 429 keeps
 * Retry-After, so the visitor sees how long to wait instead of a generic
 * failure. Only a summary is logged, since the error object holds the API
 * request and its key, and the response never reveals the internal API address.
 */
export function apiErrorResponse(e: unknown, route: string, error: string) {
  const status = (e as { status?: number })?.status

  if (status === 429) {
    const retryAfter = (e as { rawResponse?: Response }).rawResponse?.headers.get("retry-after")
    return Response.json(
      { error: "Trop de requêtes, réessayez dans quelques minutes" },
      { status: 429, headers: retryAfter ? { "Retry-After": retryAfter } : undefined },
    )
  }

  // The API also answers 404 for a missing tax, and so does a wrong API_URL
  const message = (e as { response?: { error?: { message?: string } } }).response?.error?.message
  if (status === 404 && /^(Origin|Territory) not found$/.test(message ?? "")) {
    return Response.json({ error: "Origine ou territoire indisponible" }, { status: 404 })
  }

  console.error(`[${route}] API call failed (status ${status ?? "none"}): ${(e as Error).message}`)
  return Response.json({ error }, { status: 500 })
}
