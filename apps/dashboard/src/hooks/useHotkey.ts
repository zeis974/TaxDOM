import { useEffect, useEffectEvent } from "react"

/** Calls `onPress` on Cmd or Ctrl and a letter, in place of what the browser does with it. */
export function useHotkey(letter: string, onPress: () => void) {
  const press = useEffectEvent(onPress)

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const isModified = (event.metaKey || event.ctrlKey) && !event.shiftKey && !event.altKey
      if (!isModified || event.key.toLowerCase() !== letter) return
      event.preventDefault()
      press()
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [letter])
}
