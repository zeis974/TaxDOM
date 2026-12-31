"use client"

import type { TurnstileInstance } from "@marsidev/react-turnstile"
import { useSelector } from "@tanstack/react-form"
import { useMutation, useQuery } from "@tanstack/react-query"
import type {
  ProductTaxesSimulatorResult,
  ResolvedCandidate,
  ResolveProductTaxesResult,
} from "@taxdom/types"
import { useMemo, useRef, useState } from "react"
import { toast } from "sonner"

import { taxFormOpts, useAppForm } from "@/hooks/form"
import { originQueryOptions } from "@/lib/queries/origins"
import { territoryQueryOptions } from "@/lib/queries/territories"
import ProductCandidates from "./ProductCandidates"
import { Section } from "./ProductTaxesSimulator.styled"
import TaxSimulatorForm from "./ProductTaxesSimulatorForm"
import ProductTaxesSimulatorOverlay from "./ProductTaxesSimulatorOverlay"
import type { TaxSimulatorFormLabel } from "./types"

export default function TaxSimulatorService() {
  const [focusInput, setFocusInput] = useState<TaxSimulatorFormLabel | null>(null)
  const [result, setResult] = useState<ProductTaxesSimulatorResult | null>(null)
  const [candidates, setCandidates] = useState<ResolvedCandidate[]>([])
  const [query, setQuery] = useState("")
  const turnstileRef = useRef<TurnstileInstance>(null)

  const form = useAppForm({
    ...taxFormOpts,
    onSubmit: ({ value }) => {
      // The client schema accepts an empty token, so that no stale field error blocks a resubmit
      if (!value["cf-turnstile-response"]) return warnMissingCaptcha()

      const formData = new FormData()
      for (const [key, fieldValue] of Object.entries(value)) {
        formData.set(key, fieldValue)
      }
      mutation.mutate(formData)
    },
    onSubmitInvalid: ({ value }) => {
      if (!value["cf-turnstile-response"]) warnMissingCaptcha()
    },
  })

  const { data: originOptions = [] } = useQuery(originQueryOptions)
  const { data: territoryOptions = [] } = useQuery(territoryQueryOptions)

  const originValue = useSelector(form.store, (state) => state.values.origin)
  const territoryValue = useSelector(form.store, (state) => state.values.territory)

  const mutation = useMutation<ResolveProductTaxesResult, Error, FormData>({
    mutationFn: async (formData: FormData) => {
      const res = await fetch("/api/product-taxes", {
        method: "POST",
        body: formData,
      })
      if (!res.ok) {
        const error = await res.json().catch(() => ({}))
        throw new Error(error.error || "Request failed")
      }
      return (await res.json()) as ResolveProductTaxesResult
    },
    onSuccess: (data) => {
      resetCaptcha()
      setQuery(data.query)

      if (data.taxes) {
        setResult({ product: data.resolvedLabel ?? data.query, taxes: data.taxes })
        setCandidates([])
        return
      }

      if (data.candidates.length > 0) {
        setCandidates(data.candidates)
        setResult(null)
        return
      }

      setCandidates([])
      setResult(null)

      if (data.resolvedLabel) {
        toast.warning("Taux non disponibles", {
          description: `Nous n'avons pas les taux de « ${data.resolvedLabel} » pour ce DOM.`,
        })
        return
      }

      toast.warning("Produit non reconnu", {
        description: "Essayez un autre nom de produit.",
      })
    },
    onError: (error) => {
      // A failed request leaves the single-use captcha token spent
      resetCaptcha()
      toast.error("Recherche impossible", { description: error.message })
    },
  })

  const hasResult = useMemo(() => !!result, [result])
  const hasCandidates = candidates.length > 0 && !hasResult

  function warnMissingCaptcha() {
    toast.warning("Captcha invalide", {
      description: "Veuillez valider le captcha",
    })
  }

  function resetCaptcha() {
    turnstileRef.current?.reset()
    form.setFieldValue("cf-turnstile-response", "")
  }

  function handleReset() {
    form.reset()
    turnstileRef.current?.reset()
    setResult(null)
    setCandidates([])
    setQuery("")
  }

  function handleSelectCandidate(candidate: ResolvedCandidate) {
    if (!candidate.taxes) return
    setResult({
      product: candidate.label,
      heading: candidate.source === "nomenclature" ? candidate.heading : null,
      taxes: candidate.taxes,
    })
    setCandidates([])
  }

  return (
    <Section>
      <TaxSimulatorForm
        form={form}
        turnstileRef={turnstileRef}
        onFocusInputChange={setFocusInput}
        originOptions={originOptions}
        territoryOptions={territoryOptions}
        isPending={mutation.isPending}
        hasResult={hasResult}
      />
      {hasCandidates ? (
        <ProductCandidates
          query={query}
          candidates={candidates}
          onSelect={handleSelectCandidate}
          onReset={handleReset}
        />
      ) : (
        <ProductTaxesSimulatorOverlay
          focusInput={focusInput}
          selectedCountry={originValue ?? null}
          selectedTerritory={territoryValue ?? null}
          hasResult={hasResult}
          result={result}
          onReset={handleReset}
        />
      )}
    </Section>
  )
}
