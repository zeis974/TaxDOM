import { normalize } from "./normalize"

/** `?q=` narrows a list to the names that hold it. */
export const validateNameFilter = (search: Record<string, unknown>): { q?: string } =>
  search.q ? { q: String(search.q) } : {}

export const matchesName = (name: string, text: string) => normalize(name).includes(normalize(text))
