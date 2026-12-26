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
  const debouncedQuery = useDebounce(query, 300)
  const isSearchable = [query, debouncedQuery].every((q) => q.trim().length >= minLength)
  const q = isSearchable ? debouncedQuery.trim() : ""

  const { data, isFetching } = useQuery(
    api.customsNomenclatures.search.queryOptions(
      { query: { q } },
      {
        enabled: isSearchable,
        // Seeding the idle state stops keepPreviousData from bringing back the
        // results of the search made before the field was cleared.
        initialData: isSearchable ? undefined : { data: [] },
        placeholderData: keepPreviousData,
        tuyau: { abortOnUnmount: true },
      },
    ),
  )

  const suggestions: NomenclatureSuggestion[] = data?.data ?? []

  return { suggestions, isLoading: isFetching }
}
