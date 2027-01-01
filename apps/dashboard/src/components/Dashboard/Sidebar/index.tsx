import { useState } from "react"
import { Drawer } from "vaul"
import { MenuIcon, SearchIcon, SidebarIcon } from "@/components/Icons"
import IconButton from "@/components/ui/IconButton"
import { useHotkey } from "@/hooks/useHotkey"
import { useMediaMatch } from "@/hooks/useMediaMatch"
import { type SidebarPart, storeClosedParts } from "@/lib/sidebar"
import Navigation from "./Navigation"
import SearchPalette from "./SearchPalette"
import {
  Aside,
  Header,
  Label,
  Logo,
  MenuContent,
  Overlay,
  Panel,
  SearchButton,
  TopBar,
} from "./Sidebar.styled"
import UserMenu, { type SidebarUser } from "./UserMenu"

interface SidebarProps {
  user: SidebarUser
  defaultClosedParts: SidebarPart[]
}

/** From this width the sidebar takes the place of the top bar and its drawer. */
const DESKTOP = "(width >= 1024px)"

/** The menu of the user closes first: the drawer waits for the next Escape. */
function closeUserMenuFirst(event: KeyboardEvent) {
  const menu = document.querySelector<HTMLElement>(":popover-open")
  if (!menu) return
  event.preventDefault()
  menu.hidePopover()
}

export default function Sidebar({ user, defaultClosedParts }: SidebarProps) {
  const [closedParts, setClosedParts] = useState(defaultClosedParts)
  const [isMenuOpen, setIsMenuOpen] = useState(false)
  const [isSearching, setIsSearching] = useState(false)

  const isCollapsed = closedParts.includes("collapsed")
  // The drawer is portalled out of the top bar: hiding the bar would leave it open
  useMediaMatch(DESKTOP, () => setIsMenuOpen(false))

  const openSearch = () => setIsSearching(true)

  useHotkey("k", () => {
    // An open drawer may hold a form, which leaving the page would lose
    if (!document.querySelector('[role="dialog"]')) openSearch()
  })

  const setClosed = (part: SidebarPart, isClosed: boolean) => {
    // A section also says it is open when it first shows
    if (closedParts.includes(part) === isClosed) return
    const next = closedParts.filter((other) => other !== part)
    if (isClosed) next.push(part)
    setClosedParts(next)
    storeClosedParts(next)
  }

  return (
    <>
      <Aside data-collapsed={isCollapsed}>
        <Panel>
          <Header>
            {/* First, to stay under the pointer whatever the width */}
            <IconButton
              label={isCollapsed ? "Déplier le menu" : "Réduire le menu"}
              onClick={() => setClosed("collapsed", !isCollapsed)}
            >
              <SidebarIcon />
            </IconButton>
            <Logo>TaxDOM</Logo>
          </Header>
          <SearchButton type="button" aria-haspopup="dialog" onClick={openSearch}>
            <SearchIcon />
            <Label>Rechercher</Label>
            <kbd>⌘K</kbd>
          </SearchButton>
          <Navigation closedParts={closedParts} onFold={setClosed} isCollapsed={isCollapsed} />
          <UserMenu user={user} />
        </Panel>
      </Aside>
      <TopBar>
        <Logo>TaxDOM</Logo>
        <IconButton label="Rechercher" aria-haspopup="dialog" onClick={openSearch}>
          <SearchIcon />
        </IconButton>
        <Drawer.Root open={isMenuOpen} onOpenChange={setIsMenuOpen} direction="left">
          <Drawer.Trigger asChild>
            <IconButton label="Ouvrir le menu">
              <MenuIcon />
            </IconButton>
          </Drawer.Trigger>
          <Drawer.Portal>
            <Overlay />
            <MenuContent
              aria-describedby={undefined}
              aria-label="Menu"
              onEscapeKeyDown={closeUserMenuFirst}
            >
              <Drawer.Title hidden>Menu</Drawer.Title>
              <Panel>
                <Header>
                  <Logo>TaxDOM</Logo>
                </Header>
                <Navigation
                  closedParts={closedParts}
                  onFold={setClosed}
                  onNavigate={() => setIsMenuOpen(false)}
                />
                <UserMenu user={user} />
              </Panel>
            </MenuContent>
          </Drawer.Portal>
        </Drawer.Root>
      </TopBar>
      {isSearching ? <SearchPalette onClose={() => setIsSearching(false)} /> : null}
    </>
  )
}
