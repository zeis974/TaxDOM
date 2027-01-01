import { styled } from "@/panda/jsx"

export const Container = styled("section", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "{spacing.md}",
    "& h3": {
      fontSize: "{fontSizes.body-md}",
      fontWeight: "600",
    },
    "& p": {
      fontSize: "{fontSizes.body-sm}",
      color: "{colors.textMuted}",
    },
  },
})

export const ThemeContainer = styled("div", {
  base: {
    display: "grid",
    gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
    gap: "{spacing.md}",
    "@media (width < 480px)": {
      gap: "{spacing.sm}",
    },
  },
})

export const ThemeButton = styled("button", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "{spacing.sm}",
    fontFamily: "{fonts.nativeFont}",
    fontSize: "{fontSizes.body-sm}",
    fontWeight: "600",
    textAlign: "center",
    color: "{colors.textMuted}",
    background: "none",
    border: "none",
    borderRadius: "{radii.md}",
    cursor: "pointer",
    "& > svg": {
      width: "100%",
      height: "auto",
      borderRadius: "{radii.md}",
      // Not a border: the previews of the current theme would blend into the modal without it
      boxShadow: "0 0 0 1px color-mix(in srgb, {colors.border} 30%, transparent)",
      transition: "box-shadow 150ms ease",
    },
    "&:hover > svg": {
      boxShadow: "0 0 0 1px {colors.border}",
    },
    "&:focus-visible": {
      outline: "2px solid {colors.primary}",
      outlineOffset: "4px",
    },
    '&[aria-pressed="true"]': {
      color: "{colors.foreground}",
      "& > svg": {
        boxShadow: "0 0 0 2px {colors.primary}",
      },
    },
  },
})
