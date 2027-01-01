import { styled } from "@/panda/jsx"

export const InputContainer = styled("div", {
  base: {
    position: "relative",
    display: "flex",
    flexDirection: "column",
    gap: "{spacing.xs}",
    minWidth: "0",
    fontFamily: "{fonts.nativeFont}",
    color: "{colors.foreground}",
    "& > label": {
      display: "flex",
      flexWrap: "wrap",
      justifyContent: "space-between",
      columnGap: "{spacing.sm}",
      fontSize: "{fontSizes.body-sm}",
      fontWeight: "600",
      lineHeight: "1.5",
      userSelect: "none",
      // Error message
      "& > span": {
        fontWeight: "400",
        color: "{colors.errorFg}",
      },
    },
    "& input": {
      width: "100%",
      height: "calc({spacing.xl} + {spacing.sm})",
      paddingInline: "{spacing.s12}",
      fontFamily: "inherit",
      // Below 16px, iOS zooms in on the focused field
      fontSize: "{fontSizes.body-md}",
      color: "{colors.foreground}",
      textOverflow: "ellipsis",
      background: "{colors.background}",
      border: "1px solid transparent",
      borderRadius: "{radii.md}",
      outline: "none",
      transition: "border-color 150ms ease, box-shadow 150ms ease",
      "&::placeholder": {
        color: "{colors.textMuted}",
        opacity: "1",
      },
      "&:hover:not(:focus, :disabled)": {
        borderColor: "{colors.border}",
      },
      "&:focus": {
        borderColor: "{colors.primary}",
        boxShadow: "0 0 0 3px color-mix(in srgb, {colors.primary} 15%, transparent)",
      },
      '&[aria-invalid="true"]': {
        borderColor: "{colors.errorFg}",
        "&:focus": {
          boxShadow: "0 0 0 3px color-mix(in srgb, {colors.errorFg} 15%, transparent)",
        },
      },
      "&[disabled]": {
        cursor: "not-allowed",
      },
      '&[type="number"]': {
        appearance: "textfield",
        "&::-webkit-outer-spin-button, &::-webkit-inner-spin-button": {
          WebkitAppearance: "none",
          margin: "0",
        },
      },
    },
  },
})

/** Holds what floats over the input: unit, spinner, action. */
export const InputBox = styled("div", {
  base: {
    position: "relative",
    '&[data-unit="true"] input': {
      paddingRight: "{spacing.xl}",
    },
  },
})

export const Unit = styled("span", {
  base: {
    position: "absolute",
    right: "{spacing.s12}",
    top: "50%",
    translate: "0 -50%",
    color: "{colors.textMuted}",
    pointerEvents: "none",
  },
})
