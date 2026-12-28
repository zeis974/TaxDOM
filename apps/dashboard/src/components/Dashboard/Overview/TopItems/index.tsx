import { Container, Header, List, ListItem, NoData } from "./TopItems.styled"

interface TopItemsProps {
  title: string
  items: { id: string; name: string; productsCount: number }[]
}

export default function TopItems({ title, items }: TopItemsProps) {
  if (items.length === 0) {
    return (
      <Container>
        <Header>
          <h2>{title}</h2>
        </Header>
        <NoData>Aucune donnée disponible</NoData>
      </Container>
    )
  }

  return (
    <Container>
      <Header>
        <h2>{title}</h2>
        <span>{items.length} éléments</span>
      </Header>
      <List>
        {items.map((item, index) => (
          <ListItem key={item.id}>
            <div className="rank">{index + 1}</div>
            <div className="info">
              <span className="name">{item.name}</span>
              <span className="count">{item.productsCount} produits</span>
            </div>
            <div className="value">{item.productsCount}</div>
          </ListItem>
        ))}
      </List>
    </Container>
  )
}
