import { styled } from "@/panda/jsx"

export const SearchError = styled("p", {
  base: {
    margin: "0",
    padding: "{spacing.sm} {spacing.s12}",
    borderRadius: "{radii.md}",
    background: "{colors.errorBg}",
    color: "{colors.errorFg}",
    fontSize: "{fontSizes.label-md}",
    fontFamily: "{fonts.nativeFont}",
  },
})
