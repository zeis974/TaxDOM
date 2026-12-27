import * as m from "motion/react-m"
import { styled } from "@/panda/jsx"

// Text is set explicitly so `currentColor` stays the tool accent for bars, dots and swatches.
// Anchored to the bottom so the card never moves when the description wraps differently.
export const Scene = styled(m.div, {
  base: {
    position: "absolute",
    left: "{spacing.lg}",
    right: "0",
    bottom: "0",
    height: "calc({spacing.xl} * 10)",
    pointerEvents: "none",
    // Chips reset `color` to the foreground, so the accent is also kept in a variable
    "--scene-accent": "{colors.primary}",
    color: "var(--scene-accent)",
    '&[data-variant="orange"]': {
      "--scene-accent": "{colors.accentOrange}",
    },
    // Accent glow behind the cards
    "&::before": {
      content: '""',
      position: "absolute",
      inset: "calc({spacing.xl} * -2) 0 0 calc({spacing.xl} * -2)",
      background:
        "radial-gradient(closest-side, color-mix(in srgb, currentColor 22%, transparent), transparent)",
      "@media (prefers-reduced-motion: no-preference)": {
        animation: "pulse 4s ease-in-out infinite",
      },
    },
  },
})

// No text on the back card, only placeholder bars hinting at a second screen
export const BackCard = styled(m.div, {
  base: {
    position: "absolute",
    top: "0",
    left: "calc({spacing.xl} * 3)",
    right: "calc({spacing.xl} * -1)",
    display: "flex",
    flexDirection: "column",
    gap: "{spacing.s12}",
    height: "calc({spacing.xl} * 6)",
    padding: "{spacing.md}",
    border: "1px solid color-mix(in srgb, {colors.border} 30%, transparent)",
    borderRadius: "{radii.lg}",
    background: "color-mix(in srgb, {colors.background} 60%, {colors.elevated})",
  },
})

export const Card = styled(m.div, {
  base: {
    position: "absolute",
    top: "{spacing.xl}",
    left: "0",
    display: "flex",
    flexDirection: "column",
    gap: "{spacing.s12}",
    width: "calc({spacing.xl} * 10)",
    // Runs past the bottom edge so shorter bodies never leave an empty card foot
    height: "calc({spacing.xl} * 10)",
    padding: "{spacing.md}",
    overflow: "hidden",
    border: "1px solid color-mix(in srgb, {colors.border} 30%, transparent)",
    borderRadius: "{radii.lg}",
    background: "{colors.background}",
    boxShadow: "0 24px 48px -16px {colors.shadow}, 0 4px 12px -4px {colors.shadow}",
  },
})

export const Header = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "{spacing.sm}",
    color: "{colors.foreground}",
    fontSize: "{fontSizes.body-sm}",
    fontWeight: "700",
    "& svg": {
      width: "{spacing.lg}",
      height: "{spacing.lg}",
    },
  },
})

export const Label = styled("span", {
  base: {
    color: "{colors.foreground}",
    fontSize: "{fontSizes.label-md}",
    whiteSpace: "nowrap",
    '&[data-weight="bold"]': {
      fontWeight: "700",
    },
    '&[data-tone="muted"]': {
      color: "{colors.textMuted}",
    },
  },
})

export const Bar = styled(m.span, {
  base: {
    display: "block",
    flexShrink: "0",
    width: "calc({spacing.xl} * 2)",
    height: "{spacing.sm}",
    borderRadius: "{radii.full}",
    transformOrigin: "left",
    background: "color-mix(in srgb, {colors.textMuted} 25%, transparent)",
    '&[data-tone="accent"]': {
      background: "currentColor",
    },
    // Light sweep across the result once it is computed
    "&[data-shine]": {
      backgroundImage:
        "linear-gradient(90deg, transparent 30%, color-mix(in srgb, {colors.background} 45%, transparent) 50%, transparent 70%)",
      backgroundSize: "200% 100%",
      "@media (prefers-reduced-motion: no-preference)": {
        animation: "skeleton-shimmer 2.4s linear infinite",
      },
    },
    '&[data-w="xs"]': {
      width: "{spacing.md}",
    },
    '&[data-w="sm"]': {
      width: "{spacing.xl}",
    },
    '&[data-w="md"]': {
      width: "calc({spacing.xl} + {spacing.md})",
    },
    '&[data-w="xl"]': {
      width: "calc({spacing.xl} * 3)",
    },
    '&[data-w="full"]': {
      flex: "1",
      width: "auto",
    },
    '&[data-h="lg"]': {
      height: "{spacing.s12}",
    },
  },
})

export const Row = styled(m.div, {
  base: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: "{spacing.md}",
    minHeight: "{spacing.s20}",
  },
})

export const Field = styled(m.div, {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "{spacing.sm}",
    padding: "{spacing.sm} {spacing.s12}",
    border: "1px solid color-mix(in srgb, {colors.border} 40%, transparent)",
    borderRadius: "{radii.md}",
    color: "{colors.foreground}",
    fontSize: "{fontSizes.label-md}",
    // Magnifier glyph
    "&::before": {
      content: '""',
      flexShrink: "0",
      width: "{spacing.s12}",
      height: "{spacing.s12}",
      border: "2px solid {colors.textMuted}",
      borderRadius: "{radii.full}",
    },
  },
})

export const Caret = styled(m.span, {
  base: {
    width: "2px",
    height: "{spacing.md}",
    marginLeft: "calc({spacing.xs} * -1)",
    background: "currentColor",
  },
})

export const Chips = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "{spacing.sm}",
    color: "{colors.textMuted}",
    fontSize: "{fontSizes.label-md}",
  },
})

export const Chip = styled(m.span, {
  base: {
    padding: "{spacing.xs} {spacing.sm}",
    borderRadius: "{radii.full}",
    background: "{colors.elevated}",
    color: "{colors.foreground}",
    fontSize: "{fontSizes.label-md}",
    fontWeight: "600",
    '&[data-tone="accent"]': {
      background: "color-mix(in srgb, var(--scene-accent) 16%, {colors.background})",
    },
  },
})

export const Thumb = styled("span", {
  base: {
    flexShrink: "0",
    width: "{spacing.s20}",
    height: "{spacing.s20}",
    borderRadius: "{radii.sm}",
    background: "color-mix(in srgb, currentColor 18%, {colors.elevated})",
  },
})

export const Item = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "{spacing.sm}",
  },
})

export const Divider = styled(m.hr, {
  base: {
    border: "none",
    borderTop: "1px dashed color-mix(in srgb, {colors.border} 50%, transparent)",
  },
})
