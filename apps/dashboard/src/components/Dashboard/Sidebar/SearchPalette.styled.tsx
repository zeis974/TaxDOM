import { styled } from "@/panda/jsx"

export const Palette = styled("dialog", {
  base: {
    position: "fixed",
    inset: "15dvh auto auto 50%",
    width: "min(calc({spacing.xl} * 18), calc(100vw - {spacing.xl}))",
    overflow: "hidden",
    fontFamily: "{fonts.nativeFont}",
    fontSize: "{fontSizes.body-sm}",
    lineHeight: "1.5",
    color: "{colors.foreground}",
    background: "{colors.background}",
    border: "1px solid color-mix(in srgb, {colors.border} 30%, transparent)",
    borderRadius: "{radii.lg}",
    boxShadow: "0 32px 80px {colors.shadow}",
    translate: "-50% 0",
    animation: "fadeIn 150ms ease",
    "&::backdrop": {
      background: "{colors.overlay}",
    },
  },
})

export const Field = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "{spacing.s12}",
    paddingInline: "{spacing.md}",
    borderBottom: "1px solid color-mix(in srgb, {colors.border} 30%, transparent)",
    "& > svg": {
      flexShrink: "0",
      color: "{colors.textMuted}",
    },
    // The only field of the dialog always has the focus: its caret is enough to show it
    "& > input": {
      flex: "1",
      minWidth: "0",
      height: "calc({spacing.lg} * 2)",
      fontFamily: "inherit",
      fontSize: "{fontSizes.body-md}",
      color: "{colors.foreground}",
      background: "none",
      border: "none",
      outline: "none",
      "&::placeholder": {
        color: "{colors.textMuted}",
        opacity: "1",
      },
    },
  },
})

export const Results = styled("ul", {
  base: {
    maxHeight: "min(calc({spacing.xl} * 12), 60dvh)",
    padding: "{spacing.sm}",
    overflowY: "auto",
    overscrollBehavior: "contain",
    scrollbarWidth: "thin",
  },
})

export const Result = styled("li", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "{spacing.s12}",
    padding: "{spacing.sm} {spacing.s12}",
    borderRadius: "{radii.md}",
    cursor: "pointer",
    "& > svg": {
      flexShrink: "0",
      width: "{spacing.s20}",
      height: "{spacing.s20}",
      color: "{colors.textMuted}",
    },
    "& > span": {
      flex: "1",
      overflow: "hidden",
      fontWeight: "600",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
    },
    "& > small": {
      flexShrink: "0",
      fontSize: "{fontSizes.label-md}",
      fontVariantNumeric: "tabular-nums",
      color: "{colors.textMuted}",
    },
    '&[data-active="true"]': {
      background: "{colors.elevated}",
    },
  },
})

export const Empty = styled("p", {
  base: {
    padding: "{spacing.lg} {spacing.md}",
    textAlign: "center",
    color: "{colors.textMuted}",
  },
})
