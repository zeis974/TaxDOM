import { useEffect, useRef } from "react"

/**
 * Opens and closes a native modal `<dialog>` with a state. The browser then handles the backdrop,
 * the focus and Escape: pass `onClose` to the element to keep the state in sync.
 *
 * @param open - Whether the dialog is open.
 * @returns The ref of the `<dialog>`.
 */
export function useDialog(open: boolean) {
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
  }, [open])

  return ref
}
