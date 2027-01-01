import { useEffect, useEffectEvent } from "react"

/**
 * Calls `onPress` on Cmd (macOS) or Ctrl and a letter, in place of what the browser does with it.
 * Ctrl is left alone on macOS, where text fields use it to edit.
 */
export function useHotkey(letter: string, onPress: () => void) {
  const press = useEffectEvent(onPress)

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const isMac = /Mac|iPhone|iPad/.test(navigator.platform)
      const modifier = isMac ? event.metaKey : event.ctrlKey
      const isModified = modifier && !event.shiftKey && !event.altKey
      if (!isModified || event.key.toLowerCase() !== letter) return
      event.preventDefault()
      press()
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [letter])
}
