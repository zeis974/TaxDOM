export const THEMES = ["system", "light", "dark"] as const

export type Theme = (typeof THEMES)[number]

const COOKIE = "theme"
const ONE_YEAR = 60 * 60 * 24 * 365
const SITE_DOMAIN = "taxdom.re"

/**
 * Applies the stored choice, or the one of the system. It runs inline before the first paint, so it
 * can only use what it is given and what the page holds.
 */
function applyTheme(cookie: string) {
  const stored = new RegExp(`(?:^|;\\s*)${cookie}=(light|dark)(?:;|$)`).exec(document.cookie)?.[1]
  const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches
  const theme = stored ?? (prefersDark ? "dark" : "light")
  const root = document.documentElement
  root.classList.remove("light", "dark")
  root.classList.add(theme)
  root.dataset.theme = theme
  root.style.colorScheme = theme
  root.style.backgroundColor = theme === "dark" ? "#121212" : "#ffffff"
}

export const THEME_INIT_SCRIPT = `(${applyTheme})(${JSON.stringify(COOKIE)})`

export const refreshTheme = () => applyTheme(COOKIE)

export function readTheme(): Theme {
  const stored = new RegExp(`(?:^|;\\s*)${COOKIE}=([^;]*)`).exec(document.cookie)?.[1]
  return THEMES.find((theme) => theme === stored) ?? "system"
}

/** Shares its cookie with the public site, down to the domain. */
export function storeTheme(theme: Theme) {
  // Served from anywhere else, the browser would refuse the whole cookie
  const { hostname } = location
  const isOnSite = hostname === SITE_DOMAIN || hostname.endsWith(`.${SITE_DOMAIN}`)
  const domain = isOnSite ? `; domain=${SITE_DOMAIN}` : ""
  // biome-ignore lint/suspicious/noDocumentCookie: the Cookie Store API is missing from Firefox
  document.cookie = `${COOKIE}=${theme}; path=/; max-age=${ONE_YEAR}; SameSite=Lax${domain}`
  refreshTheme()
}
