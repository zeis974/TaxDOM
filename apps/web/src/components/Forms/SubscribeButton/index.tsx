"use client"

import Button from "@/components/ui/Button"

import { Spinner } from "./SubscribeButton.styled"

interface SubscribeButtonProps {
  label: string
  /** Replaces the label while the answer is awaited. */
  pendingLabel: string
  /** Never for a field left empty: submitting is what points at it. */
  disabled?: boolean
  pending?: boolean
}

export default function SubscribeButton({
  label,
  pendingLabel,
  disabled = false,
  pending = false,
}: SubscribeButtonProps) {
  return (
    <Button type="submit" variant="primary" disabled={disabled || pending}>
      {pending ? <Spinner aria-hidden="true" /> : null}
      {pending ? pendingLabel : label}
    </Button>
  )
}
