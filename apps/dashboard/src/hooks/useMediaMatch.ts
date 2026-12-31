import { useEffect } from "react"

/** Calls `onMatch` each time the window starts matching the media query. */
export function useMediaMatch(query: string, onMatch: () => void) {
  useEffect(() => {
    const media = window.matchMedia(query)
    const handleChange = () => {
      if (media.matches) onMatch()
    }

    media.addEventListener("change", handleChange)
    return () => media.removeEventListener("change", handleChange)
  }, [query, onMatch])
}
