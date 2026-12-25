// Field errors are plain strings for custom validators but `{ message }` issues for
// Standard Schema validators (Zod), so both shapes are normalized here.
export function getErrorMessages(errors: unknown[]): string[] {
  const messages = errors.map((error) => {
    if (typeof error === "string") return error
    if (error && typeof error === "object" && "message" in error) return String(error.message)
    return ""
  })

  return [...new Set(messages.filter(Boolean))]
}
