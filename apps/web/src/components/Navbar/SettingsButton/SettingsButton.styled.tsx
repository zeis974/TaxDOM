import { styled } from "@/panda/jsx"

export const Container = styled("div", {
  base: {
    "& svg": {
      width: "{spacing.lg}",
      height: "{spacing.lg}",
      "@media (prefers-reduced-motion: no-preference)": {
        transition: "rotate 250ms ease",
      },
    },
    "& button:hover svg": {
      rotate: "45deg",
    },
  },
})
