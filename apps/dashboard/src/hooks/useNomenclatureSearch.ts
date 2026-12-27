import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { useDebounce } from "@taxdom/ui/hooks"
import { api } from "@/lib/api"

export type NomenclatureSuggestion = {
  code: string
  description: string
  chapter: number
  alinea: number
  parentCode: string | null
}

export function useNomenclatureSearch(query: string, minLength = 2) {
  // A too short input is not debounced, so the term it replaces is forgotten at once.
  const debouncedQuery = useDebounce(query, query.trim().length < minLength ? 0 : 300)
  const isSearchable = [query, debouncedQuery].every((q) => q.trim().length >= minLength)
  const q = isSearchable ? debouncedQuery.trim() : ""

  const { data, isError, isFetching, isPlaceholderData } = useQuery(
    api.customsNomenclatures.search.queryOptions(
      { query: { q } },
      {
        enabled: isSearchable,
        // A RITA sync changes the results, so a term searched again is fetched again.
        staleTime: 0,
        // Seeding the idle state stops keepPreviousData from bringing back the
        // results of the search made before the field was cleared.
        initialData: isSearchable ? undefined : { data: [] },
        placeholderData: keepPreviousData,
        tuyau: { abortOnUnmount: true },
      },
    ),
  )

  const suggestions: NomenclatureSuggestion[] = data?.data ?? []

  // Whether the suggestions may belong to another term than the one typed.
  const isStale = query.trim() !== debouncedQuery.trim() || isPlaceholderData

  // A failure of the term being replaced says nothing about the one typed.
  const hasFailed = isError && !isStale

  return { suggestions, isLoading: isFetching, isStale, hasFailed }
}
