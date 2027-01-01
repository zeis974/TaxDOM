import type { LinkProps } from "@tanstack/react-router"
import type { ReactNode } from "react"
import {
  CategoriesIcon,
  CustomsTreeIcon,
  HomeIcon,
  OriginsIcon,
  ProductsIcon,
  TerritoriesIcon,
  TransporterIcon,
} from "@/components/Icons"
import type { SidebarPart } from "@/lib/sidebar"

export interface NavItem {
  to: NonNullable<LinkProps["to"]>
  icon: ReactNode
  label: string
}

export const mainItems: NavItem[] = [{ to: "/", icon: <HomeIcon />, label: "Accueil" }]

export const navGroups: { id: SidebarPart; label: string; items: NavItem[] }[] = [
  {
    id: "catalogue",
    label: "Catalogue",
    items: [
      { to: "/products", icon: <ProductsIcon />, label: "Produits" },
      { to: "/categories", icon: <CategoriesIcon />, label: "Catégories" },
      { to: "/customs-tree", icon: <CustomsTreeIcon />, label: "Nomenclatures SH" },
    ],
  },
  {
    id: "calcul",
    label: "Calcul",
    items: [
      { to: "/origins", icon: <OriginsIcon />, label: "Origines" },
      { to: "/territories", icon: <TerritoriesIcon />, label: "Territoires" },
      { to: "/transporters", icon: <TransporterIcon />, label: "Transporteurs" },
    ],
  },
]

export const allItems = [...mainItems, ...navGroups.flatMap((group) => group.items)]
