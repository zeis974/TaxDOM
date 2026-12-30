import { styled } from "@/panda/jsx"

/** Sidebar next to the page, or a top bar above it when there is no room for both. */
export const Section = styled("div", {
  base: {
    display: "flex",
    gap: "{spacing.lg}",
    height: "100dvh",
    overflow: "hidden",
    "@media (width < 1024px)": {
      flexDirection: "column",
      gap: "0",
    },
  },
})

export const Content = styled("div", {
  base: {
    flex: "1",
    minWidth: "0",
    minHeight: "0",
    overflowY: "auto",
    // The left side leaves room for the focus rings, cut by the scrolling area
    padding: "0 {spacing.lg} 0 {spacing.xs}",
    // A margin, not a padding: a stuck page header would let the list show through above it
    marginTop: "{spacing.s12}",
    "@media (width < 1024px)": {
      padding: "0 {spacing.md}",
      marginTop: "{spacing.xs}",
    },
  },
})
