import type { Route } from "next"
import type { JSX } from "react"
import { ParcelToolIcon, RatesToolIcon } from "@/components/Icons"
import type { IllustrationKind } from "./MegaMenu/Illustration"
import { ToolAccent } from "./ToolAccent.styled"

export type Tool = {
  name: string
  // Tile label in the mobile menu
  shortName: string
  summary: string
  description: string
  icon: JSX.Element
  slug: Route
  visual: {
    kind: IllustrationKind
    title: string
  }
}

export const tools: Tool[] = [
  {
    name: "Rechercher les taux",
    shortName: "Taux",
    summary: "Les taxes applicables à un produit",
    description:
      "Trouve l'octroi de mer, l'OMR et la TVA applicables à un produit selon son origine.",
    icon: (
      <ToolAccent>
        <RatesToolIcon />
      </ToolAccent>
    ),
    slug: "/",
    visual: { kind: "rates", title: "Taux applicables" },
  },
  {
    name: "Simuler le coût d'un colis",
    shortName: "Colis",
    summary: "Les taxes et frais d'un envoi",
    description: "Estime les taxes et frais à payer sur un colis de plusieurs produits.",
    icon: (
      <ToolAccent data-variant="orange">
        <ParcelToolIcon />
      </ToolAccent>
    ),
    slug: "/simulator",
    visual: { kind: "parcel", title: "Simulation de colis" },
  },
]
