import { useQuery, useSuspenseQuery } from "@tanstack/react-query"
import { createFileRoute } from "@tanstack/react-router"
import type { Category } from "@taxdom/types"
import { Suspense } from "react"
import AddCategory from "@/components/Dashboard/Categories/AddCategory"
import CategoryCard from "@/components/Dashboard/Categories/CategoryCard"
import { CategoriesGridSkeleton } from "@/components/Dashboard/Categories/Skeletons"
import { ErrorComponent } from "@/components/ErrorComponent"
import { EntityList, PageContainer, PageHeader } from "@/components/shared"
import { NameFilter } from "@/components/shared/NameFilter"
import { api } from "@/lib/api"
import { matchesName, validateNameFilter } from "@/lib/nameFilter"

export const Route = createFileRoute("/_dashboard-layout/categories")({
  loader: ({ context }) => {
    const { queryClient } = context
    void queryClient.prefetchQuery(api.categories.index.queryOptions())
  },
  validateSearch: validateNameFilter,
  errorComponent: ErrorComponent,
  component: CategoriesPage,
})

const EmptyIcon = (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    fill="none"
    viewBox="0 0 24 24"
    strokeWidth={1.5}
    stroke="currentColor"
  >
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      d="M9.568 3H5.25A2.25 2.25 0 003 5.25v4.318c0 .597.237 1.17.659 1.591l9.581 9.581c.699.699 1.78.872 2.607.33a18.095 18.095 0 005.223-5.223c.542-.827.369-1.908-.33-2.607L11.16 3.66A2.25 2.25 0 009.568 3z"
    />
    <path strokeLinecap="round" strokeLinejoin="round" d="M6 6h.008v.008H6V6z" />
  </svg>
)

function CategoriesPage() {
  const { q } = Route.useSearch()
  const { data } = useQuery(api.categories.index.queryOptions())
  const count = (data as Category[] | undefined)?.length

  return (
    <PageContainer>
      <PageHeader
        title="Gestion des catégories"
        count={q ? undefined : count}
        countLabel="catégories"
        actions={<AddCategory />}
      />
      <Suspense fallback={<CategoriesGridSkeleton />}>
        <CategoriesContent />
      </Suspense>
    </PageContainer>
  )
}

function CategoriesContent() {
  const { q } = Route.useSearch()
  const { data } = useSuspenseQuery(api.categories.index.queryOptions())
  const categories = data as unknown as Category[]

  const shown = q
    ? categories.filter(({ categoryName }) => matchesName(categoryName, q))
    : categories

  return (
    <>
      {q ? <NameFilter to="/categories" text={q} count={shown.length} /> : null}
      <EntityList
        items={shown}
        getKey={(category) => category.categoryID}
        renderItem={(category) => <CategoryCard category={category} editable />}
        emptyIcon={EmptyIcon}
        emptyTitle={q ? "Aucune catégorie ne correspond" : "Aucune catégorie disponible"}
        emptyDescription={
          q
            ? "Essayez un autre nom."
            : "Ajoutez votre première catégorie en cliquant sur le bouton ci-dessus."
        }
      />
    </>
  )
}
