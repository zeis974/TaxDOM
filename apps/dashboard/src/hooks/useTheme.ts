import { useSyncExternalStore } from "react"
import { readTheme, refreshTheme, storeTheme, type Theme } from "@/lib/theme"

const listeners = new Set<() => void>()

const notify = () => {
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void) {
  const systemTheme = window.matchMedia("(prefers-color-scheme: dark)")
  const followSystem = () => {
    refreshTheme()
    listener()
  }
  listeners.add(listener)
  systemTheme.addEventListener("change", followSystem)
  return () => {
    listeners.delete(listener)
    systemTheme.removeEventListener("change", followSystem)
  }
}

const readResolvedTheme = (): "light" | "dark" =>
  document.documentElement.dataset.theme === "dark" ? "dark" : "light"

/** Theme chosen by the user, and the one it comes down to on this device. */
export function useTheme() {
  const theme = useSyncExternalStore<Theme>(subscribe, readTheme, () => "system")
  const resolvedTheme = useSyncExternalStore<"light" | "dark">(
    subscribe,
    readResolvedTheme,
    () => "light",
  )

  const setTheme = (next: Theme) => {
    storeTheme(next)
    notify()
  }

  return { theme, resolvedTheme, setTheme }
}
