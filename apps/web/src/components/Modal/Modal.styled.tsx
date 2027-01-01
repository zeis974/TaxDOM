import { styled } from "@/panda/jsx"

export const Dialog = styled("dialog", {
  base: {
    inset: "0",
    width: "calc(100% - {spacing.xl})",
    maxWidth: "calc({spacing.xl} * 22)",
    maxHeight: "calc(100dvh - {spacing.xl})",
    margin: "auto",
    overflowY: "auto",
    overscrollBehavior: "contain",
    fontFamily: "{fonts.nativeFont}",
    color: "{colors.foreground}",
    background: "{colors.background}",
    border: "none",
    borderRadius: "{radii.lg}",
    opacity: "0",
    scale: "0.96",
    "&[open]": {
      opacity: "1",
      scale: "1",
    },
    "&::backdrop": {
      background: "{colors.overlay}",
      opacity: "0",
    },
    "&[open]::backdrop": {
      opacity: "1",
    },
    // Browsers without allow-discrete just skip the exit
    "@media (prefers-reduced-motion: no-preference)": {
      transition:
        "opacity 150ms ease, scale 150ms ease, display 150ms allow-discrete, overlay 150ms allow-discrete",
      "&::backdrop": {
        transition: "opacity 150ms, display 150ms allow-discrete, overlay 150ms allow-discrete",
      },
      "@starting-style": {
        "&[open]": {
          opacity: "0",
          scale: "0.96",
        },
        "&[open]::backdrop": {
          opacity: "0",
        },
      },
    },
  },
})

export const Body = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "{spacing.md}",
    padding: "{spacing.lg}",
    "@media (width < 480px)": {
      padding: "{spacing.md}",
    },
  },
})

export const Header = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: "{spacing.md}",
  },
})

export const Title = styled("h2", {
  base: {
    fontSize: "{fontSizes.headline-md}",
    fontWeight: "700",
    lineHeight: "1.35",
  },
})
