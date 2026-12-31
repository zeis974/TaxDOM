import type { ButtonHTMLAttributes, ReactNode } from "react"

import { IconButtonStyled } from "./IconButton.styled"

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** Read by screen readers and shown as a tooltip, since the button has no text. */
  label: string
  children: ReactNode
  /** `surface` is the default button on an `elevated` panel. */
  variant?: "default" | "surface"
}

export default function IconButton({ label, variant = "default", ...props }: IconButtonProps) {
  return (
    <IconButtonStyled
      type="button"
      aria-label={label}
      title={label}
      data-variant={variant}
      {...props}
    />
  )
}
