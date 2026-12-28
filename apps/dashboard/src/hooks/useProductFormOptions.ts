import { useQuery } from "@tanstack/react-query"
import { client } from "@/lib/api"

interface FormOption {
  name: string
  value: string
  taxID?: string
}

export function useProductFormOptions() {
  return useQuery({
    queryKey: ["productFormOptions"],
    queryFn: async () => {
      const categoriesRaw = await client.api.categories.index({})

      const categories: FormOption[] = categoriesRaw.map((c) => ({
        name: c.categoryName,
        value: c.categoryID,
        taxID: c.taxID,
      }))

      return { categories }
    },
    staleTime: 5 * 60 * 1000,
  })
}
