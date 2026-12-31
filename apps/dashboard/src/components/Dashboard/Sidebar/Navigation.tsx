import { Link, useLocation } from "@tanstack/react-router"
import { ChevronDownIcon } from "@/components/shared/icons"
import type { SidebarPart } from "@/lib/sidebar"
import { mainItems, type NavItem, navGroups } from "./navItems"
import { Group, Label, List, Nav } from "./Sidebar.styled"

/** A page nested under an item, such as the rules editor, keeps that item active. */
const isCurrent = (pathname: string, to: string) =>
  to === "/" ? pathname === "/" : pathname === to || pathname.startsWith(`${to}/`)

function NavList({ items, onNavigate }: { items: NavItem[]; onNavigate?: () => void }) {
  const { pathname } = useLocation()

  return (
    <List>
      {items.map(({ to, icon, label }) => {
        const isActive = isCurrent(pathname, to)
        return (
          <li key={to}>
            <Link
              to={to}
              data-active={isActive}
              aria-current={isActive ? "page" : undefined}
              onClick={onNavigate}
            >
              {icon}
              <Label>{label}</Label>
            </Link>
          </li>
        )
      })}
    </List>
  )
}

interface NavigationProps {
  closedParts: SidebarPart[]
  onFold: (section: SidebarPart, isFolded: boolean) => void
  onNavigate?: () => void
  /** Reduced to its icons: every section is open, whatever the user folded. */
  isCollapsed?: boolean
}

export default function Navigation({
  closedParts,
  onFold,
  onNavigate,
  isCollapsed = false,
}: NavigationProps) {
  return (
    <Nav aria-label="Menu principal">
      <NavList items={mainItems} onNavigate={onNavigate} />
      {navGroups.map(({ id, label, items }) => (
        <Group
          key={id}
          open={isCollapsed || !closedParts.includes(id)}
          // Opened by the reduced sidebar, a section keeps the state the user left it in
          onToggle={(e) => {
            if (!isCollapsed) onFold(id, !e.currentTarget.open)
          }}
        >
          <summary>
            <ChevronDownIcon />
            {label}
          </summary>
          <NavList items={items} onNavigate={onNavigate} />
        </Group>
      ))}
    </Nav>
  )
}
