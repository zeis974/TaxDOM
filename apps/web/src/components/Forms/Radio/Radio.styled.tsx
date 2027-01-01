import { styled } from "@/panda/jsx"

export const Container = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "{spacing.xs}",
    minWidth: "0",
    fontFamily: "{fonts.nativeFont}",
    fontSize: "{fontSizes.body-sm}",
    lineHeight: "1.5",
    color: "{colors.foreground}",
  },
})

export const Legend = styled("span", {
  base: {
    display: "flex",
    flexWrap: "wrap",
    justifyContent: "space-between",
    columnGap: "{spacing.sm}",
    fontWeight: "600",
    "& > span": {
      fontWeight: "400",
      color: "{colors.errorFg}",
    },
  },
})

export const Options = styled("div", {
  base: {
    display: "flex",
    gap: "{spacing.xs}",
    height: "calc({spacing.xl} + {spacing.sm})",
    padding: "{spacing.xs}",
    borderRadius: "{radii.md}",
    background: "{colors.background}",
  },
})

export const Option = styled("div", {
  base: {
    position: "relative",
    flex: "1",
    "& > label": {
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      height: "100%",
      borderRadius: "{radii.sm}",
      fontWeight: "600",
      color: "{colors.textMuted}",
      userSelect: "none",
      cursor: "pointer",
      transition: "background 150ms ease, color 150ms ease",
    },
    // Transparent rather than hidden, so the choice stays reachable with the keyboard
    "& > input": {
      position: "absolute",
      inset: "0",
      width: "100%",
      height: "100%",
      opacity: "0",
      cursor: "pointer",
      "&:hover + label": {
        color: "{colors.foreground}",
      },
      "&:checked + label": {
        color: "{colors.infoFg}",
        background: "{colors.infoBg}",
      },
      "&:focus-visible + label": {
        outline: "2px solid {colors.primary}",
        outlineOffset: "2px",
      },
      "&:disabled": {
        cursor: "not-allowed",
      },
    },
  },
})
