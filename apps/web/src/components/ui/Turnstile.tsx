"use client"

import { type TurnstileInstance, Turnstile as TurnstileWidget } from "@marsidev/react-turnstile"
import { useTheme } from "@wrksz/themes/client"

type TurnstileProps = {
  ref?: React.Ref<TurnstileInstance>
  onSuccess?: (token: string) => void
  onExpire?: () => void
}

export default function Turnstile({ ref, onSuccess, onExpire }: TurnstileProps) {
  const { resolvedTheme } = useTheme()

  return (
    <TurnstileWidget
      ref={ref}
      onSuccess={onSuccess}
      onExpire={onExpire}
      siteKey={process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY as string}
      options={{ theme: resolvedTheme === "dark" ? "dark" : "light", size: "flexible" }}
    />
  )
}
