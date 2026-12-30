import { styled } from "@/panda/jsx"

export const User = styled("div", {
  base: {
    anchorScope: "--account",
  },
})

export const UserButton = styled("button", {
  base: {
    anchorName: "--account",
    display: "flex",
    alignItems: "center",
    // Centers the picture under the icons, and starts the name under the labels
    gap: "calc({spacing.s12} / 2)",
    width: "100%",
    padding: "{spacing.sm} {spacing.s12} {spacing.sm} calc({spacing.s12} / 2)",
    overflow: "hidden",
    fontFamily: "inherit",
    textAlign: "left",
    color: "{colors.foreground}",
    background: "none",
    border: "none",
    borderRadius: "{radii.md}",
    cursor: "pointer",
    transition: "background 150ms ease",
    "& > svg": {
      flexShrink: "0",
      color: "{colors.textMuted}",
    },
    "&:hover, &:has(+ :popover-open)": {
      background: "{colors.background}",
    },
    "&:focus-visible": {
      outline: "2px solid {colors.primary}",
      outlineOffset: "2px",
    },
    "& > :not(:first-child)": {
      transition: "opacity 150ms ease",
    },
    '[data-collapsed="true"] &': {
      "& > :not(:first-child)": {
        opacity: "0",
      },
    },
  },
})

export const Avatar = styled("span", {
  base: {
    display: "grid",
    flexShrink: "0",
    placeItems: "center",
    width: "{spacing.xl}",
    height: "{spacing.xl}",
    overflow: "hidden",
    fontSize: "{fontSizes.label-md}",
    fontWeight: "600",
    color: "{colors.infoFg}",
    background: "{colors.infoBg}",
    borderRadius: "{radii.full}",
    "& > img": {
      width: "100%",
      height: "100%",
      objectFit: "cover",
    },
  },
})

export const Identity = styled("span", {
  base: {
    flex: "1",
    display: "flex",
    flexDirection: "column",
    minWidth: "0",
    fontSize: "{fontSizes.label-md}",
    color: "{colors.textMuted}",
    "& > *": {
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
    },
    "& > strong": {
      fontSize: "{fontSizes.body-sm}",
      fontWeight: "600",
      color: "{colors.foreground}",
    },
  },
})

/** Above the account, or beside it once the sidebar is reduced. */
export const Menu = styled("div", {
  base: {
    position: "fixed",
    positionAnchor: "--account",
    inset: "auto",
    // In the corner of the account, for the browsers without anchor positioning
    bottom: "calc({spacing.xl} * 2 + {spacing.md})",
    left: "{spacing.lg}",
    width: "calc({spacing.xl} * 7)",
    "@supports (anchor-name: --account)": {
      bottom: "calc(anchor(top) + {spacing.sm})",
      left: "anchor(left)",
      width: "anchor-size(width)",
    },
    margin: "0",
    padding: "{spacing.s12}",
    fontFamily: "{fonts.nativeFont}",
    lineHeight: "1.5",
    color: "{colors.foreground}",
    background: "{colors.background}",
    border: "1px solid color-mix(in srgb, {colors.border} 30%, transparent)",
    borderRadius: "{radii.lg}",
    boxShadow: "0 16px 32px -16px {colors.shadow}, 0 4px 12px -4px {colors.shadow}",
    // Only while open: the browser hides a closed popover with `display`
    "&:popover-open": {
      display: "flex",
      flexDirection: "column",
      gap: "{spacing.s12}",
      animation: "fadeIn 150ms ease",
    },
    // Already in sight on the button
    "& > :first-child": {
      display: "none",
    },
    '[data-collapsed="true"] &': {
      bottom: "{spacing.lg}",
      left: "calc({spacing.xl} * 3)",
      "@supports (anchor-name: --account)": {
        bottom: "anchor(bottom)",
        left: "calc(anchor(right) + {spacing.lg})",
        width: "calc({spacing.xl} * 7)",
      },
      "& > :first-child": {
        display: "flex",
      },
    },
  },
})

export const LogoutButton = styled("button", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "{spacing.s12}",
    height: "calc({spacing.xl} + {spacing.xs})",
    paddingInline: "{spacing.sm}",
    fontFamily: "inherit",
    fontSize: "{fontSizes.body-sm}",
    fontWeight: "600",
    color: "{colors.foreground}",
    background: "none",
    border: "none",
    borderRadius: "{radii.md}",
    cursor: "pointer",
    transition: "background 150ms ease",
    "& > svg": {
      width: "{spacing.s20}",
      height: "{spacing.s20}",
      color: "{colors.textMuted}",
    },
    "&:hover:not(:disabled)": {
      background: "{colors.elevated}",
    },
    "&:focus-visible": {
      outline: "2px solid {colors.primary}",
      outlineOffset: "2px",
    },
    "&:disabled": {
      opacity: "0.5",
      cursor: "not-allowed",
    },
  },
})
