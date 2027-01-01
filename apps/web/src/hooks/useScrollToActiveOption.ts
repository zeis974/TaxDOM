import type { Virtualizer } from "@tanstack/react-virtual"
import { useEffect } from "react"

/**
 * Keeps the active option of a virtualized listbox visible, and shows new options from the top.
 *
 * @param virtualizer - Virtualizer of the list.
 * @param activeIndex - Index of the active option, negative when there is none.
 * @param options - Listed options, scrolled again when they change.
 */
export function useScrollToActiveOption<S extends Element, I extends Element>(
  virtualizer: Virtualizer<S, I>,
  activeIndex: number,
  options: readonly unknown[],
) {
  // biome-ignore lint/correctness/useExhaustiveDependencies: new options move the list too
  useEffect(() => {
    virtualizer.scrollToIndex(Math.max(activeIndex, 0), { align: "auto" })
  }, [virtualizer, activeIndex, options])
}
