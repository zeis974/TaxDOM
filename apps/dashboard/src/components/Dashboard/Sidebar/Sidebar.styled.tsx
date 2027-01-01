import { Drawer } from "vaul"
import { styled } from "@/panda/jsx"

/** Too low for every entry at full height: they get closer, rather than hide below. */
const LOW_WINDOW = "@media (height < 672px)"

/**
 * `data-collapsed` reduces it to its icons, which only its width does: they keep their place, so
 * nothing jumps under the pointer. The menu of small screens is never reduced.
 */
export const Aside = styled("aside", {
  base: {
    flexShrink: "0",
    width: "calc({spacing.xl} * 8)",
    margin: "{spacing.s12} 0 {spacing.s12} {spacing.s12}",
    background: "{colors.elevated}",
    borderRadius: "{radii.lg}",
    transition: "width 200ms ease",
    '&[data-collapsed="true"]': {
      // An entry down to its icon and its padding, plus the padding of the panel
      width: "calc({spacing.xl} * 2 + {spacing.xs})",
    },
    "@media (width < 1024px)": {
      display: "none",
    },
    "@media (prefers-reduced-motion: reduce)": {
      transition: "none",
    },
  },
})

export const TopBar = styled("header", {
  base: {
    display: "none",
    "@media (width < 1024px)": {
      display: "flex",
      alignItems: "center",
      gap: "{spacing.sm}",
      padding: "{spacing.s12} {spacing.md} {spacing.sm}",
      "& > p": {
        flex: "1",
      },
    },
  },
})

export const Overlay = styled(Drawer.Overlay, {
  base: {
    position: "fixed",
    inset: "0",
    zIndex: "40",
    background: "{colors.overlay}",
  },
})

export const MenuContent = styled(Drawer.Content, {
  base: {
    position: "fixed",
    inset: "0 auto 0 0",
    zIndex: "50",
    width: "min(calc({spacing.xl} * 9), 85vw)",
    background: "{colors.elevated}",
    boxShadow: "32px 0 80px {colors.shadow}",
    outline: "none",
  },
})

export const Panel = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "{spacing.md}",
    height: "100%",
    padding: "{spacing.s12}",
    fontFamily: "{fonts.nativeFont}",
    lineHeight: "1.5",
    color: "{colors.foreground}",
    [LOW_WINDOW]: {
      gap: "{spacing.s12}",
    },
  },
})

export const Logo = styled("p", {
  base: {
    fontFamily: "{fonts.rowdies}",
    fontSize: "{fontSizes.headline-lg}",
    lineHeight: "1.25",
    color: "{colors.foreground}",
  },
})

export const Header = styled("div", {
  base: {
    display: "flex",
    flexShrink: "0",
    alignItems: "center",
    height: "calc({spacing.xl} + {spacing.sm})",
    overflow: "hidden",
    "& > button": {
      // As wide as a reduced entry, which lines up its icon with the others
      width: "calc({spacing.xl} + {spacing.s12})",
      borderRadius: "{radii.md}",
      color: "{colors.textMuted}",
      // No outline on hover: it would touch the wordmark
      "&:hover:not(:disabled)": {
        color: "{colors.foreground}",
        borderColor: "transparent",
      },
      // Inside, or the header would cut it
      "&:focus-visible": {
        outlineOffset: "-2px",
      },
    },
    "& > p": {
      transition: "opacity 150ms ease",
      "&:first-child": {
        paddingLeft: "{spacing.s12}",
      },
    },
    '[data-collapsed="true"] &': {
      "& > p": {
        opacity: "0",
      },
    },
  },
})

/** Name of an entry. Once the sidebar is reduced, it only shows as the tooltip of the icon. */
export const Label = styled("span", {
  base: {
    flex: "1",
    minWidth: "0",
    overflow: "hidden",
    textAlign: "left",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
    transition: "opacity 150ms ease",
    // Not `display` nor `visibility`: the entry would lose its name for screen readers
    '[data-collapsed="true"] &': {
      opacity: "0",
    },
    '[data-collapsed="true"] :is(a, button):is(:hover, :focus-visible) > &': {
      // Out of the scrolling area, which would cut it
      position: "fixed",
      positionAnchor: "--entry",
      // Past the sidebar and level with the icon, for the browsers without anchor positioning
      left: "calc({spacing.xl} * 3)",
      "@supports (anchor-name: --entry)": {
        top: "anchor(center)",
        left: "calc(anchor(right) + {spacing.md})",
        translate: "0 -50%",
      },
      zIndex: "30",
      padding: "{spacing.xs} {spacing.sm}",
      fontSize: "{fontSizes.label-md}",
      fontWeight: "600",
      color: "{colors.foreground}",
      background: "{colors.background}",
      border: "1px solid color-mix(in srgb, {colors.border} 30%, transparent)",
      borderRadius: "{radii.md}",
      boxShadow: "0 4px 12px -4px {colors.shadow}",
      opacity: "1",
      pointerEvents: "none",
      transition: "none",
      animation: "fadeIn 150ms ease",
    },
  },
})

export const SearchButton = styled("button", {
  base: {
    anchorName: "--entry",
    anchorScope: "--entry",
    display: "flex",
    flexShrink: "0",
    alignItems: "center",
    gap: "{spacing.s12}",
    height: "calc({spacing.xl} + {spacing.sm})",
    // The border is part of the padding, for the icon to line up with the others
    paddingInline: "calc({spacing.s12} - 1px)",
    overflow: "hidden",
    fontFamily: "inherit",
    fontSize: "{fontSizes.body-sm}",
    color: "{colors.textMuted}",
    background: "{colors.background}",
    border: "1px solid transparent",
    borderRadius: "{radii.md}",
    cursor: "pointer",
    transition: "border-color 150ms ease",
    "& > svg": {
      flexShrink: "0",
      width: "{spacing.s20}",
      height: "{spacing.s20}",
    },
    "& > kbd": {
      fontFamily: "inherit",
      fontSize: "{fontSizes.label-md}",
    },
    "&:hover": {
      borderColor: "{colors.border}",
    },
    "&:focus-visible": {
      outline: "2px solid {colors.primary}",
      outlineOffset: "2px",
    },
  },
})

/** Scrolls on its own, between the search and the account. */
export const Nav = styled("nav", {
  base: {
    flex: "1",
    display: "flex",
    flexDirection: "column",
    gap: "{spacing.md}",
    minHeight: "0",
    overflowX: "hidden",
    overflowY: "auto",
    overscrollBehavior: "contain",
    scrollbarWidth: "thin",
    [LOW_WINDOW]: {
      gap: "{spacing.sm}",
    },
    '[data-collapsed="true"] &': {
      // It would take its room from the icons
      scrollbarWidth: "none",
    },
  },
})

/** Section that folds. Once the sidebar is reduced, it is always open, under a mere line. */
export const Group = styled("details", {
  base: {
    position: "relative",
    "& > summary": {
      display: "flex",
      alignItems: "center",
      gap: "{spacing.s12}",
      height: "calc({spacing.lg} + {spacing.xs})",
      marginBottom: "{spacing.xs}",
      paddingInline: "{spacing.s12}",
      overflow: "hidden",
      fontSize: "{fontSizes.label-md}",
      fontWeight: "600",
      whiteSpace: "nowrap",
      color: "{colors.textMuted}",
      borderRadius: "{radii.md}",
      cursor: "pointer",
      userSelect: "none",
      // Safari keeps its own triangle otherwise
      "&::-webkit-details-marker": {
        display: "none",
      },
      "& > svg": {
        flexShrink: "0",
        // Centered under the icons of the entries, which are larger
        marginInline: "calc(({spacing.s20} - {spacing.md}) / 2)",
        transition: "rotate 150ms ease",
      },
      "&:hover": {
        color: "{colors.foreground}",
      },
      "&:focus-visible": {
        outline: "2px solid {colors.primary}",
        outlineOffset: "-2px",
      },
    },
    "&:not([open]) > summary > svg": {
      rotate: "-90deg",
    },
    // Folded over the current page, the section stands for it
    '&:not([open]):has([data-active="true"]) > summary': {
      color: "{colors.infoFg}",
      background: "{colors.infoBg}",
    },
    '[data-collapsed="true"] &': {
      // Keeps the room of the title, so that the icons stay where they are
      "& > summary": {
        visibility: "hidden",
      },
      "&::before": {
        content: '""',
        position: "absolute",
        top: "calc(({spacing.lg} + {spacing.xs}) / 2)",
        insetInline: "{spacing.s12}",
        borderTop: "1px solid color-mix(in srgb, {colors.border} 50%, transparent)",
      },
    },
  },
})

export const List = styled("ul", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "{spacing.xs}",
    [LOW_WINDOW]: {
      gap: "0",
    },
    "& a": {
      anchorName: "--entry",
      anchorScope: "--entry",
      position: "relative",
      display: "flex",
      alignItems: "center",
      gap: "{spacing.s12}",
      height: "calc({spacing.xl} + {spacing.xs})",
      [LOW_WINDOW]: {
        height: "{spacing.xl}",
      },
      paddingInline: "{spacing.s12}",
      fontSize: "{fontSizes.body-sm}",
      fontWeight: "600",
      color: "{colors.foreground}",
      borderRadius: "{radii.md}",
      transition: "background 150ms ease",
      "& > svg": {
        flexShrink: "0",
        width: "{spacing.s20}",
        height: "{spacing.s20}",
      },
      '&:not([data-active="true"])': {
        "& > svg": {
          color: "{colors.textMuted}",
        },
        "&:hover": {
          background: "{colors.background}",
        },
      },
      '&[data-active="true"]': {
        color: "{colors.infoFg}",
        background: "{colors.infoBg}",
      },
      // Inside, or the scrolling area would cut it
      "&:focus-visible": {
        outline: "2px solid {colors.primary}",
        outlineOffset: "-2px",
      },
    },
  },
})
