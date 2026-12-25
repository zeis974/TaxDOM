import { AnimatePresence } from "motion/react"
import dynamic from "next/dynamic"
import { AddIcon, TaxDOMLogo } from "@/components/Icons"
import { parcelFormOpts, withForm } from "@/hooks/form"
import { searchProducts } from "@/lib/queries/products"
import { useParcelSimulatorStore } from "@/providers/ParcelSimulatorStoreProvider"
import ParcelSimulatorResult from "../ParcelSimulatorResult"

const ParcelSimulatorTemplate = dynamic(() => import("../ParcelSimulatorTemplate"), {
  ssr: false,
  loading: () => <ParcelSimulatorSkeleton />,
})

import {
  Card,
  Container,
  Loading,
  ParcelContent,
  ParcelSimulatorSkeleton,
} from "./ParcelSimulatorCards.styled"

export const ParcelSimulatorCards = withForm({
  ...parcelFormOpts,
  render: function Render({ form }) {
    const hasResult = useParcelSimulatorStore((s) => s.hasResult)

    return (
      <Container>
        <ParcelContent>
          <form.Subscribe
            selector={(s) => ({
              products: s.values.products,
              deliveryPrice: s.values.deliveryPrice,
              territory: s.values.territory,
            })}
          >
            {({ products, deliveryPrice, territory }) => {
              const allProductPrice = products.reduce((acc, product) => {
                const price = Number.parseFloat(product.price?.toString() || "0") || 0

                return acc + price
              }, 0)

              const deliveryPriceValue = Number.parseFloat(deliveryPrice?.toString() || "0") || 0
              const dutyPrice = allProductPrice + deliveryPriceValue

              return (
                <>
                  <div>
                    {dutyPrice > 10000 ? "🤑" : "Valeur en douane"} : {dutyPrice.toFixed(2)} € (HT)
                    <div>Pays : {territory}</div>
                  </div>
                  <ParcelSimulatorTemplate
                    onAddProducts={(products) => form.setFieldValue("products", products)}
                  />
                </>
              )
            }}
          </form.Subscribe>
        </ParcelContent>
        <form.Field name="products" mode="array">
          {(field) => (
            <>
              {field.state.value.map((_, i) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: <explanation>
                <Card key={i}>
                  <form.AppField name={`products[${i}].name`}>
                    {(subField) => (
                      <subField.SelectField
                        label="Produit"
                        placeholder="Type de produit"
                        options={[]}
                        onSearch={searchProducts}
                        noResultsMessage="Aucun produit trouvé"
                      />
                    )}
                  </form.AppField>
                  <form.AppField name={`products[${i}].price`}>
                    {(subField) => (
                      <subField.InputField
                        label="Prix € (HT)"
                        placeholder="0"
                        type="number"
                        disabled={false}
                      />
                    )}
                  </form.AppField>
                  <button
                    onClick={() => {
                      field.removeValue(i)
                    }}
                    type="button"
                  >
                    Supprimer
                  </button>
                </Card>
              ))}
              <button
                onClick={() => field.pushValue({ name: "", price: "" as unknown as number })}
                type="button"
                disabled={field.state.value.length === 10}
              >
                <AddIcon />
                Ajouter un produit
              </button>
            </>
          )}
        </form.Field>
        <form.Subscribe selector={(s) => [s.isFieldsValid, s.isSubmitting]}>
          {([isFieldValids, isSubmitting]) => {
            return (
              <AnimatePresence>
                {isFieldValids && isSubmitting ? (
                  <Loading
                    key="loading"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                  >
                    <div>
                      <TaxDOMLogo />
                    </div>
                    <span>Calcul en cours...</span>
                  </Loading>
                ) : null}
              </AnimatePresence>
            )
          }}
        </form.Subscribe>
        {hasResult && <ParcelSimulatorResult />}
      </Container>
    )
  },
})
