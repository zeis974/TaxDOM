import { styled } from "@/panda/jsx"

export const Spinner = styled("span", {
  base: {
    flexShrink: "0",
    width: "{spacing.md}",
    height: "{spacing.md}",
    border: "2px solid currentColor",
    borderTopColor: "transparent",
    borderRadius: "{radii.full}",
    animation: "rotate 1s linear infinite",
  },
})
