import type { SelectOption } from "@taxdom/types"
import { useDebounce } from "@taxdom/ui/hooks"
import { useEffect, useState } from "react"

type Options = {
  /** Fetches the options for a query. Must be stable, otherwise each render searches again. */
  onSearch?: (query: string) => Promise<SelectOption[]>
  /** Searches only run while true, typically the open state of the list. */
  enabled: boolean
  debounceMs: number
  /** Below this length, the results are emptied without searching. */
  minChars: number
}

/**
 * Searches the options of a select as the user types.
 *
 * Only the latest search can update `results` and `loading`: a pending one is ignored once the
 * debounced query changes, `enabled` turns false or the component unmounts.
 *
 * @param query - Raw input value, debounced here.
 * @param options - See {@link Options}.
 *
 * @example
 * const { results, loading } = useSelectSearch(inputValue, {
 *   onSearch: searchProducts,
 *   enabled: isOpen,
 *   debounceMs: 300,
 *   minChars: 2,
 * })
 */
export function useSelectSearch(
  query: string,
  { onSearch, enabled, debounceMs, minChars }: Options,
) {
  const [results, setResults] = useState<SelectOption[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const debouncedQuery = useDebounce(query, debounceMs)

  useEffect(() => {
    if (!onSearch || !enabled) return
    setError(null)
    if (debouncedQuery.length < minChars) {
      setResults([])
      return
    }

    let stale = false

    const search = async () => {
      setLoading(true)
      try {
        const options = await onSearch(debouncedQuery)
        if (!stale) setResults(options)
      } catch (error) {
        if (stale) return
        setResults([])
        setError(error instanceof Error ? error.message : null)
      } finally {
        if (!stale) setLoading(false)
      }
    }
    search()

    return () => {
      stale = true
      // The ignored search can no longer do it, and no other one may follow
      setLoading(false)
    }
  }, [debouncedQuery, enabled, onSearch, minChars])

  // The last results stay available while the next search is awaited or runs
  const isAwaited = enabled && query !== debouncedQuery && query.length >= minChars

  return { results, loading: loading || isAwaited, error }
}
