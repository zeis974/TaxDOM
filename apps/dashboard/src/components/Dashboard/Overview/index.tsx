import { Container, ContentGrid, LeftColumn, RightColumn, StatsGrid } from "./Overview.styled"
import RecentActivity from "./RecentActivity"
import StatsCard from "./StatsCard"
import TopItems from "./TopItems"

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

interface OverviewProps {
  stats: DashboardStats
  recentProducts: RecentProduct[]
  distribution: CategoryCount[]
}

const TOP_CATEGORIES = 5

export default function Overview({ stats, recentProducts, distribution }: OverviewProps) {
  return (
    <Container>
      <StatsGrid>
        <StatsCard title="Produits" value={stats.products_count} to="/products" />
        <StatsCard title="Catégories" value={stats.categories_count} to="/categories" />
        <StatsCard title="Origines" value={stats.origins_count} to="/origins" />
        <StatsCard title="Territoires" value={stats.territories_count} to="/territories" />
      </StatsGrid>
      <ContentGrid>
        <LeftColumn>
          <RecentActivity products={recentProducts} />
        </LeftColumn>
        <RightColumn>
          <TopItems
            title="Top Catégories"
            items={distribution
              .slice(0, TOP_CATEGORIES)
              .map(({ categoryID, categoryName, count }) => ({
                id: categoryID,
                name: categoryName,
                productsCount: count,
              }))}
          />
        </RightColumn>
      </ContentGrid>
    </Container>
  )
}
