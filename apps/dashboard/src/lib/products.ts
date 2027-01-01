import { queryOptions } from "@tanstack/react-query"
import { compareNames } from "@taxdom/types"
import { api, client } from "./api"

/** Most the API returns at once. */
const PAGE_SIZE = 100

const loadPage = (page: number) => client.api.products.index({ query: { page, limit: PAGE_SIZE } })

/** Whole catalogue: the API only hands it out in pages, and the list is searched on the spot. */
export const allProductsQuery = queryOptions({
  queryKey: [...api.products.pathKey(), "all"],
  queryFn: async () => {
    const first = await loadPage(1)
    const others = await Promise.all(
      Array.from({ length: Math.max(first.totalPages - 1, 0) }, (_, index) => loadPage(index + 2)),
    )
    return [first, ...others]
      .flatMap((page) => page.data)
      .sort((a, b) => compareNames(a.productName, b.productName))
  },
})
