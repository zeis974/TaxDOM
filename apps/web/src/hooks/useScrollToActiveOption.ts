import type { Virtualizer } from "@tanstack/react-virtual"
import { useEffect } from "react"

/**
 * Keeps the active option of a virtualized listbox visible.
 *
 * @param virtualizer - Virtualizer of the list.
 * @param activeIndex - Index of the active option, negative when there is none.
 */
export function useScrollToActiveOption<S extends Element, I extends Element>(
  virtualizer: Virtualizer<S, I>,
  activeIndex: number,
) {
  useEffect(() => {
    if (activeIndex >= 0) virtualizer.scrollToIndex(activeIndex, { align: "auto" })
  }, [virtualizer, activeIndex])
}
