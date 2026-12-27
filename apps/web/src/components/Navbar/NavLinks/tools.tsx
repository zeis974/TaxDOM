import type { Route } from "next"
import type { JSX } from "react"
import { ParcelToolIcon, RatesToolIcon } from "@/components/Icons"
import type { IllustrationKind } from "./MegaMenu/Illustration"
import { ToolAccent } from "./ToolAccent.styled"

export type Tool = {
  name: string
  // Tile label in the mobile menu
  shortName: string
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
    description:
      "Trouvez l'octroi de mer, l'OMR et la TVA applicables à un produit dans votre DOM.",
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
    description: "Estimez les taxes et frais à payer sur un colis d'un ou plusieurs articles.",
    icon: (
      <ToolAccent data-variant="orange">
        <ParcelToolIcon />
      </ToolAccent>
    ),
    slug: "/simulator",
    visual: { kind: "parcel", title: "Simulation de colis" },
  },
]
