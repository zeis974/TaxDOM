"use client"

import { type ReactNode, useId } from "react"

import { CloseIcon } from "@/components/Icons"
import IconButton from "@/components/ui/IconButton"
import { useDialog } from "@/hooks/useDialog"

import { Body, Dialog, Header, Title } from "./Modal.styled"

interface ModalProps {
  children: ReactNode
  title: string
  open: boolean
  onClose: () => void
}

export default function Modal({ children, title, open, onClose }: ModalProps) {
  const dialogRef = useDialog(open)
  const titleId = useId()

  return (
    <Dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      // Escape closes the dialog natively, keep the state in sync
      onClose={onClose}
      // The dialog box covers the backdrop area: a click on it, not on its content, is outside
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <Body>
        <Header>
          <Title id={titleId}>{title}</Title>
          <IconButton label="Fermer" onClick={onClose}>
            <CloseIcon />
          </IconButton>
        </Header>
        {children}
      </Body>
    </Dialog>
  )
}
