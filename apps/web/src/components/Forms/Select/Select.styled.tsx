import * as m from "motion/react-m"
import { styled } from "@/panda/jsx"

export const LoadingCircle = styled("span", {
  base: {
    position: "absolute",
    right: "{spacing.s12}",
    // Not centered with `translate`, which `rotate` would override
    top: "calc({spacing.xs} + {spacing.sm})",
    width: "{spacing.md}",
    height: "{spacing.md}",
    border: "2px solid {colors.primary}",
    borderTopColor: "transparent",
    borderRadius: "{radii.full}",
    animation: "rotate 1s linear infinite",
  },
})

/** Tells a list to pick from apart from a text field. Clicks go through to the input. */
export const Chevron = styled("span", {
  base: {
    position: "absolute",
    right: "{spacing.s12}",
    top: "calc({spacing.xs} + {spacing.sm})",
    display: "grid",
    placeItems: "center",
    width: "{spacing.md}",
    height: "{spacing.md}",
    color: "{colors.textMuted}",
    pointerEvents: "none",
    transition: "rotate 150ms ease",
    '&[data-open="true"]': {
      rotate: "180deg",
    },
  },
})

/** Interaction state, not a resting border: the list only exists while open. */
export const Popover = styled(m.div, {
  base: {
    position: "absolute",
    zIndex: "1",
    top: "calc(100% + {spacing.xs})",
    insetInline: "0",
    padding: "{spacing.xs}",
    fontSize: "{fontSizes.body-sm}",
    color: "{colors.foreground}",
    background: "{colors.background}",
    border: "1px solid color-mix(in srgb, {colors.border} 30%, transparent)",
    borderRadius: "{radii.md}",
    boxShadow: "0 16px 32px -16px {colors.shadow}, 0 4px 12px -4px {colors.shadow}",
  },
})

export const Options = styled("ul", {
  base: {
    overflowY: "auto",
    overscrollBehavior: "contain",
    scrollbarWidth: "thin",
    "& > div": {
      position: "relative",
      width: "100%",
    },
  },
})

export const Option = styled("li", {
  base: {
    position: "absolute",
    top: "0",
    left: "0",
    display: "flex",
    alignItems: "center",
    gap: "{spacing.sm}",
    width: "100%",
    paddingInline: "{spacing.sm}",
    borderRadius: "{radii.sm}",
    cursor: "pointer",
    '&[data-active="true"]:not([aria-selected="true"]), &[data-css-hover="true"]:hover:not([aria-selected="true"])':
      {
        background: "{colors.elevated}",
      },
    '&[aria-selected="true"]': {
      color: "{colors.infoFg}",
      background: "{colors.infoBg}",
    },
    '&[data-available="false"]': {
      opacity: "0.5",
    },
    "& > span:last-child": {
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
    },
  },
})

export const NoResults = styled("p", {
  base: {
    padding: "{spacing.sm}",
    color: "{colors.textMuted}",
  },
})
