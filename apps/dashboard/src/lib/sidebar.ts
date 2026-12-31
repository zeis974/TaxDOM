import { createIsomorphicFn } from "@tanstack/react-start"

const COOKIE = "sidebar"
const SEPARATOR = "."
const ONE_YEAR = 60 * 60 * 24 * 365

/** Part of the sidebar the user can close: the bar itself, or one of its sections. */
export type SidebarPart = "collapsed" | "catalogue" | "calcul"

const parse = (value = "") => value.split(SEPARATOR) as SidebarPart[]

/** Parts left closed. Read on the server too, so that the first paint is already right. */
export const readClosedParts = createIsomorphicFn()
  .server(async () => {
    const { getCookie } = await import("@tanstack/react-start/server")
    return parse(getCookie(COOKIE))
  })
  .client(async () => parse(new RegExp(`(?:^|;\\s*)${COOKIE}=([^;]*)`).exec(document.cookie)?.[1]))

export function storeClosedParts(parts: SidebarPart[]) {
  // biome-ignore lint/suspicious/noDocumentCookie: the Cookie Store API is missing from Firefox
  document.cookie = `${COOKIE}=${parts.join(SEPARATOR)}; path=/; max-age=${ONE_YEAR}; SameSite=Lax`
}
