import { useEffect, useState } from "react"

/**
 * Holds the text typed in a select, and resets it whenever the text of the selected value changes.
 *
 * @param selectedText - Text of the selected value.
 */
export function useSelectInputValue(selectedText: string) {
  const [inputValue, setInputValue] = useState(selectedText)

  useEffect(() => {
    setInputValue(selectedText)
  }, [selectedText])

  return [inputValue, setInputValue] as const
}
