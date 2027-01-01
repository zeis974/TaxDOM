import { styled } from "@/panda/jsx"

export const ButtonStyled = styled("button", {
  base: {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    gap: "{spacing.sm}",
    minHeight: "calc({spacing.xl} + {spacing.sm})",
    padding: "{spacing.sm} {spacing.md}",
    fontFamily: "{fonts.nativeFont}",
    fontSize: "{fontSizes.body-sm}",
    fontWeight: "600",
    lineHeight: "1.4",
    color: "{colors.foreground}",
    background: "{colors.elevated}",
    border: "1px solid transparent",
    borderRadius: "{radii.md}",
    cursor: "pointer",
    transition: "border-color 150ms ease, opacity 150ms ease",
    "&:hover:not(:disabled)": {
      borderColor: "{colors.border}",
    },
    // For buttons that sit on an `elevated` panel, where the default fill would not show
    '&[data-variant="surface"]': {
      background: "{colors.background}",
    },
    '&[data-variant="primary"]': {
      color: "{colors.background}",
      background: "{colors.primary}",
      "&:hover:not(:disabled)": {
        borderColor: "transparent",
        opacity: "0.85",
      },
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
