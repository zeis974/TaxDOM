import type { ButtonHTMLAttributes } from "react"

import { ButtonStyled } from "./Button.styled"

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** `surface` is the default button on an `elevated` panel. */
  variant?: "default" | "surface" | "primary"
}

export default function Button({ type = "button", variant = "default", ...props }: ButtonProps) {
  return <ButtonStyled type={type} data-variant={variant} {...props} />
}
