import { styled } from "@/panda/jsx"

// Sets the color the tool tiles fill with, matching the accent of the tool preview
export const ToolAccent = styled("span", {
  base: {
    display: "contents",
    "--tool-accent": "{colors.primary}",
    color: "var(--tool-accent)",
    '&[data-variant="orange"]': { "--tool-accent": "{colors.accentOrange}" },
    // Dark-mode accents are too light under the white glyph: darkened, every tile keeps 3.6:1
    _dark: {
      color: "color-mix(in srgb, var(--tool-accent) 70%, black)",
    },
  },
})
