import { useSuspenseQueries } from "@tanstack/react-query"
import { createFileRoute } from "@tanstack/react-router"
import { Suspense } from "react"
import Overview from "@/components/Dashboard/Overview"
import { OverviewSkeleton } from "@/components/Dashboard/Overview/Skeletons"
import { ErrorComponent } from "@/components/ErrorComponent"
import { api } from "@/lib/api"

interface DashboardStats {
  products_count: number
  categories_count: number
  origins_count: number
  territories_count: number
}

interface RecentProduct {
  productID: string
  productName: string
  category: { categoryName: string }
  createdAt: string
}

interface CategoryCount {
  categoryID: string
  categoryName: string
  count: number
}

export const Route = createFileRoute("/_dashboard-layout/")({
  loader: ({ context }) => {
    const { queryClient } = context
    void queryClient.prefetchQuery(
      api.products.count.queryOptions({}, { staleTime: 1000 * 60 * 60 }),
    )
    void queryClient.prefetchQuery(
      api.categories.count.queryOptions({}, { staleTime: 1000 * 60 * 60 }),
    )
    void queryClient.prefetchQuery(
      api.origins.count.queryOptions({}, { staleTime: 1000 * 60 * 60 }),
    )
    void queryClient.prefetchQuery(
      api.territories.count.queryOptions({}, { staleTime: 1000 * 60 * 60 }),
    )
    void queryClient.prefetchQuery(
      api.products.recent.queryOptions({}, { staleTime: 1000 * 60 * 5 }),
    )
    void queryClient.prefetchQuery(
      api.products.distribution.queryOptions({}, { staleTime: 1000 * 60 * 60 }),
    )
  },
  errorComponent: ErrorComponent,
  component: OverviewPage,
})

function OverviewPage() {
  return (
    <Suspense fallback={<OverviewSkeleton />}>
      <OverviewContent />
    </Suspense>
  )
}

function OverviewContent() {
  const [
    { data: productsCount },
    { data: categoriesCount },
    { data: originsCount },
    { data: territoriesCount },
    { data: recentProductsRaw },
    { data: distributionRaw },
  ] = useSuspenseQueries({
    queries: [
      api.products.count.queryOptions({}, { staleTime: 1000 * 60 * 60 }),
      api.categories.count.queryOptions({}, { staleTime: 1000 * 60 * 60 }),
      api.origins.count.queryOptions({}, { staleTime: 1000 * 60 * 60 }),
      api.territories.count.queryOptions({}, { staleTime: 1000 * 60 * 60 }),
      api.products.recent.queryOptions({}, { staleTime: 1000 * 60 * 5 }),
      api.products.distribution.queryOptions({}, { staleTime: 1000 * 60 * 60 }),
    ],
  })

  const stats: DashboardStats = {
    products_count: (productsCount as Record<string, number>)?.products_count ?? 0,
    categories_count: (categoriesCount as Record<string, number>)?.categories_count ?? 0,
    origins_count: (originsCount as Record<string, number>)?.origins_count ?? 0,
    territories_count: (territoriesCount as Record<string, number>)?.territories_count ?? 0,
  }

  const recentProductsArray = Array.isArray(recentProductsRaw)
    ? recentProductsRaw
    : (((recentProductsRaw as Record<string, unknown>)?.recent_products ?? []) as Array<{
        productID: string
        productName: string
        categoryName?: string
        createdAt?: string | Date | null
      }>)
  const recentProducts: RecentProduct[] = recentProductsArray.map((p) => ({
    productID: p.productID,
    productName: p.productName,
    category: { categoryName: p.categoryName ?? "" },
    createdAt:
      typeof p.createdAt === "string"
        ? p.createdAt
        : p.createdAt instanceof Date
          ? p.createdAt.toISOString()
          : "",
  }))

  const distribution = (
    Array.isArray(distributionRaw)
      ? distributionRaw
      : ((distributionRaw as Record<string, unknown>)?.distribution ?? [])
  ) as CategoryCount[]

  return <Overview stats={stats} recentProducts={recentProducts} distribution={distribution} />
}
