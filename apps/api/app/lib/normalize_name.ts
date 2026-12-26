/** Trims surrounding whitespace and converts a user-provided name to UPPERCASE. */
export function normalizeName(value: string): string {
  return value.trim().toUpperCase()
}

/**
 * Ignores case, accents and separators so "GRÈCE" matches "Grece".
 * Kept in the API: `@taxdom/types` is a dev dependency, absent from the production image.
 */
export function normalizeCountryName(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[\s'’\-–—_·]/g, "")
    .toUpperCase()
}
