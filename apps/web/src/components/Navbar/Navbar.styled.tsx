import { styled } from "@/panda/jsx"

export const Nav = styled("nav", {
  base: {
    width: "100%",
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    padding: "{spacing.s12} {spacing.xl}",
    height: "{sizes.navbarHeight}",
    _touch: {
      padding: "{spacing.s12} {spacing.md}",
    },
    "& > div:first-of-type": {
      display: "flex",
      position: "relative",
      "& > a": {
        color: "{colors.foreground}",
        fontSize: "clamp(1.4rem, 5vw, 2rem)",
        fontFamily: "{fonts.rowdies}",
        borderRadius: "{radii.sm}",
        "&:focus-visible": {
          outline: "2px solid {colors.primary}",
          outlineOffset: "4px",
        },
      },
    },
  },
})
