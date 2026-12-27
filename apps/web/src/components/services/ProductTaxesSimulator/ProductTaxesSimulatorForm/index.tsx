"use client"

import type { TurnstileInstance } from "@marsidev/react-turnstile"
import type { TaxSimulatorFormLabel } from "@/components/services/ProductTaxesSimulator/types"
import Turnstile from "@/components/ui/Turnstile"
import { taxFormOpts, withForm } from "@/hooks/form"
import { searchProducts } from "@/lib/queries/products"

import { CaptchaContainer } from "./TaxSimulatorForm.styled"

const MAX_NAME_LENGTH = 200

// The search API rejects longer input, which the field would report as an outage
async function searchCatalogue(value: string) {
  return value.trim().length > MAX_NAME_LENGTH ? [] : searchProducts(value)
}

interface TaxSimulatorFormProps {
  turnstileRef: React.RefObject<TurnstileInstance | null>
  onFocusInputChange: (value: TaxSimulatorFormLabel | null) => void
  originOptions: { name: string }[]
  territoryOptions: { name: string }[]
  isPending: boolean
  hasResult: boolean
}

const TaxSimulatorForm = withForm({
  ...taxFormOpts,
  props: {
    turnstileRef: { current: null } as unknown as React.RefObject<TurnstileInstance | null>,
    onFocusInputChange: () => {},
    originOptions: [],
    territoryOptions: [],
    isPending: false,
    hasResult: false,
  } as TaxSimulatorFormProps,
  render: function Render({
    form,
    turnstileRef,
    onFocusInputChange,
    originOptions,
    territoryOptions,
    isPending,
    hasResult,
  }) {
    function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
      e.preventDefault()
      form.handleSubmit()
    }

    return (
      <form onSubmit={handleSubmit}>
        <form.AppField name="query">
          {(field) => (
            <field.SelectField
              label="Produit"
              placeholder="Nom du produit"
              onSearch={searchCatalogue}
              onFocus={() => onFocusInputChange("query")}
              noResultsMessage="Aucun produit trouvé"
            />
          )}
        </form.AppField>
        <form.AppField name="origin">
          {(field) => (
            <field.SelectField
              label="Territoire d'origine"
              placeholder="FRANCE"
              options={originOptions}
              onFocus={() => onFocusInputChange("origin")}
            />
          )}
        </form.AppField>
        <form.AppField name="territory">
          {(field) => (
            <field.SelectField
              label="Territoire d'application"
              placeholder="REUNION"
              options={territoryOptions}
              onFocus={() => onFocusInputChange("territory")}
            />
          )}
        </form.AppField>
        <CaptchaContainer>
          <Turnstile
            ref={turnstileRef}
            onSuccess={(token) => form.setFieldValue("cf-turnstile-response", token)}
            onExpire={() => form.setFieldValue("cf-turnstile-response", "")}
          />
        </CaptchaContainer>
        <form.AppForm>
          <form.SubscribeButton
            label={isPending ? "Chargement..." : "Rechercher"}
            disabled={isPending || hasResult}
          />
        </form.AppForm>
      </form>
    )
  },
})

export default TaxSimulatorForm
