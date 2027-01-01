import { Link } from "@tanstack/react-router"
import { countOf } from "@/lib/format"
import { styled } from "@/panda/jsx"

const Filter = styled("p", {
  base: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "baseline",
    gap: "{spacing.s12}",
    marginBottom: "{spacing.md}",
    fontFamily: "{fonts.nativeFont}",
    fontSize: "{fontSizes.body-sm}",
    color: "{colors.textMuted}",
    "& > a": {
      fontWeight: "600",
      color: "{colors.primary}",
    },
  },
})

type NameFilterProps = {
  to: "/categories" | "/products"
  text: string
  count: number
}

/** Says what narrows the list, with the way back to all of it. */
export function NameFilter({ to, text, count }: NameFilterProps) {
  return (
    <Filter role="status">
      {countOf(count, "résultat")} pour « {text} »
      <Link to={to} search={{}}>
        Tout afficher
      </Link>
    </Filter>
  )
}
