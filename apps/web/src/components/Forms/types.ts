import type { SelectOption } from "@taxdom/types"

export type InputProps = {
  label: string
  type?: "text" | "number"
  placeholder: string
  /** Shown at the end of the field, such as "€". */
  unit?: string
  disabled?: boolean
}

export type RadioProps = {
  label: string
  options: string[]
  disabled?: boolean
}

export type SelectCommonProps = {
  label: string
  placeholder?: string
  loading?: boolean
}

export type SelectFieldProps = SelectCommonProps & {
  options?: SelectOption[]
  onSearch?: (query: string) => Promise<SelectOption[]>
  searchDebounceMs?: number
  searchMinChars?: number
  onFocus?: () => void
  noResultsMessage?: string
  name?: string
}
