import { styled } from "@/panda/jsx"

export const IconButtonStyled = styled("button", {
  base: {
    display: "grid",
    flexShrink: "0",
    placeItems: "center",
    width: "calc({spacing.xl} + {spacing.sm})",
    height: "calc({spacing.xl} + {spacing.sm})",
    color: "{colors.foreground}",
    background: "{colors.elevated}",
    border: "1px solid transparent",
    borderRadius: "{radii.full}",
    cursor: "pointer",
    transition: "border-color 150ms ease",
    "&:hover:not(:disabled)": {
      borderColor: "{colors.border}",
    },
    '&[data-variant="surface"]': {
      background: "{colors.background}",
    },
    "&:focus-visible": {
      outline: "2px solid {colors.primary}",
      outlineOffset: "2px",
    },
    "&[disabled]": {
      opacity: "0.5",
      cursor: "not-allowed",
    },
  },
})
