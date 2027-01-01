"use client"

import dynamic from "next/dynamic"
import { useState } from "react"
import { SettingIcon } from "@/components/Icons"
import Modal from "@/components/Modal"
import IconButton from "@/components/ui/IconButton"

import { Container } from "./SettingsButton.styled"

const Settings = dynamic(() => import("@/components/Settings"))

export default function SettingsButton() {
  const [open, setOpen] = useState(false)

  return (
    <>
      <Container>
        <IconButton label="Réglages" aria-haspopup="dialog" onClick={() => setOpen(true)}>
          <SettingIcon />
        </IconButton>
      </Container>
      <Modal title="Réglages" open={open} onClose={() => setOpen(false)}>
        <Settings />
      </Modal>
    </>
  )
}
