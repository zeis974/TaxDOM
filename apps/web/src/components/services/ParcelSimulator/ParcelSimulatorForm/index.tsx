"use client"

import { TurnstileInstance } from "@marsidev/react-turnstile"
import { mergeForm, useTransform } from "@tanstack/react-form-nextjs"
import { useQuery } from "@tanstack/react-query"
import { useActionState, useEffect, useRef } from "react"
import { toast } from "sonner"

import calculateParcel from "@/actions/calculateParcel"
import { parcelFormOpts, useAppForm } from "@/hooks/form"
import { originQueryOptions } from "@/lib/queries/origins"
import { territoryQueryOptions } from "@/lib/queries/territories"
import { transporterQueryOptions } from "@/lib/queries/transporters"
import { useParcelSimulatorStore } from "@/providers/ParcelSimulatorStoreProvider"

import { ParcelSimulatorCards } from "../ParcelSimulatorCards"
import ParcelSimulatorFormFields from "../ParcelSimulatorFormFields"

import { Container } from "./ParcelSimulator.styled"

export default function ParcelSimulator() {
  const [state, action, isPending] = useActionState(calculateParcel, null)
  // Only a server-validation form state may be merged: mergeForm copies every key, and the
  // other action results have no values, which would wipe the form.
  const formState = state && "errors" in state ? state : null

  const setHasResult = useParcelSimulatorStore((s) => s.setHasResult)
  const setResult = useParcelSimulatorStore((s) => s.setResult)

  const turnstileRef = useRef<TurnstileInstance>(null)

  useEffect(() => {
    if (!state) return

    if ("apiError" in state) {
      toast.error("Calcul impossible", { description: state.apiError })
      turnstileRef.current?.reset()
    }

    if ("errors" in state && state.errors?.[0]?.message === "Please validate the captcha") {
      toast.warning("Captcha invalide", {
        description: "Veuillez valider le captcha",
      })
    }

    if ("taxes" in state) {
      setHasResult(true)
      setResult(state)
      turnstileRef.current?.reset()
    }
  }, [setHasResult, setResult, state])

  const form = useAppForm({
    ...parcelFormOpts,
    transform: useTransform(
      (baseForm) => (formState ? mergeForm(baseForm, formState) : baseForm),
      [formState],
    ),
    onSubmitInvalid: ({ value }) => {
      if (value.products.length === 0) {
        toast.info("Veuillez ajouter au moins un produit")
      }
    },
  })

  const { data: originOptions = [] } = useQuery(originQueryOptions)
  const { data: territoryOptions = [] } = useQuery(territoryQueryOptions)
  const { data: transporterOptions = [] } = useQuery(transporterQueryOptions)

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    const formData = new FormData(e.currentTarget)
    const token = formData.get("cf-turnstile-response")

    if (!token) {
      e.preventDefault()
      toast.warning("Captcha invalide", {
        description: "Veuillez valider le captcha",
      })
      // Nothing is sent, but the missing fields still get marked
      await form.handleSubmit()
      return
    }

    // The form action runs even when the client validation fails, so invalid values must block it
    if (!parcelFormOpts.validators.onSubmit.safeParse(form.state.values).success) {
      e.preventDefault()
    }

    await form.handleSubmit()
  }

  return (
    <Container>
      <form action={action} onSubmit={handleSubmit}>
        <ParcelSimulatorFormFields
          form={form}
          turnstileRef={turnstileRef}
          originOptions={originOptions}
          territoryOptions={territoryOptions}
          transporterOptions={transporterOptions}
          isPending={isPending}
        />
        <ParcelSimulatorCards form={form} />
      </form>
    </Container>
  )
}
