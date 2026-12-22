import { useParcelSimulatorStore } from "@/providers/ParcelSimulatorStoreProvider"

import {
  Container,
  DutyInfo,
  Informations,
  ProductCard,
  ProductsContainer,
  TaxesContainer,
  TaxesInfo,
  TaxesInformations,
} from "./ParcelSimulatorResult.styled"

export default function ParcelSimulatorResult() {
  const result = useParcelSimulatorStore((s) => s.result)

  if (!result) return null

  const { applicable: taxesApplicability, privateCustomer: isBetweenIndividuals } = result.taxesInfo
  const isTaxed = taxesApplicability !== "no"

  const omrPrice = Math.round((result.dutyPrice * result.taxes.omr) / 100)
  const omPrice = Math.round((result.dutyPrice * result.taxes.om) / 100)
  const tvaPrice = Math.round((result.dutyPrice * result.taxes.tva) / 100)

  const estimatedTotal = result.totalTaxes.toFixed(2)

  const headlines = {
    no: "Votre envoi ne sera pas taxé et vous recevrez le colis sans surcoût.",
    maybe: `Votre colis peut être soumis à des droits et taxes de douane (estimation : ${estimatedTotal} €).`,
    yes: `Votre colis est soumis à des droits et taxes de douane (estimation : ${estimatedTotal} €).`,
  }

  return (
    <Container>
      <Informations>
        <TaxesInformations data-taxed={isTaxed}>
          <h1>{headlines[taxesApplicability]}</h1>
          <hr />
          <div>
            <h3>Comprendre la taxation</h3>
            <div>
              {isTaxed ? (
                <div>
                  <p>
                    Le montant se compose de <span>{omrPrice} euros</span> d'OMR,{" "}
                    <span>{omPrice} euros</span> d'OM et <span>{tvaPrice} euros</span> de TVA.
                  </p>
                  <p>
                    {isBetweenIndividuals
                      ? "Votre envoi est déclaré comme un envoi entre particuliers."
                      : "Votre envoi est déclaré comme un envoi commercial."}
                  </p>
                  <p>
                    Les droits et taxes sont calculés sur la valeur en douane du colis. Seul le
                    bureau de douane fixe le montant définitif.
                  </p>
                  <p>
                    Des <span>frais de gestion</span> de <span>{result.carrierFee} euros</span> vous
                    seront prélevés pour le dédouanement de votre colis.
                  </p>
                </div>
              ) : (
                <>
                  {isBetweenIndividuals && (
                    <p>
                      Envoyé entre <span>particuliers</span>
                    </p>
                  )}
                  <p>
                    La valeur déclarée du colis ne dépasse pas le seuil de franchise applicable à
                    votre envoi.
                  </p>
                  <p>
                    Les frais sont prélevés seulement si des taxes sont dues. Si vous en êtes
                    exonéré ou que les taxes ont été payées intégralement à l’achat, alors vous ne
                    payez pas non plus de <span>frais de gestion</span>.
                  </p>
                </>
              )}
            </div>
          </div>
        </TaxesInformations>
      </Informations>
      <ProductsContainer>
        <div>
          <h1>{(result?.products?.length ?? 0) < 1 ? "Produit" : "Produits"}</h1>
          <span>
            {result?.products?.length}
            /10
          </span>
        </div>
        <div>
          {result?.products.map((product) => (
            <ProductCard key={product.name}>
              <span>{product.name.charAt(0).toUpperCase() + product.name.slice(1)}</span>
              <span>{product.price} €</span>
            </ProductCard>
          ))}
        </div>
      </ProductsContainer>
      <TaxesContainer>
        <TaxesInfo>
          <h1>Taxes</h1>
          <div>
            <div>
              <p title="TVA à l'importation">
                <span>{`${result?.taxes?.tva}%`}</span> TVA
              </p>
            </div>
            <div>
              <p title="Octroi de mer régional">
                <span>{`${result?.taxes?.omr}%`}</span> OMR
              </p>
            </div>
            <div>
              <p title="Octroi de mer">
                <span>{`${result?.taxes?.om}%`}</span> OM
              </p>
            </div>
          </div>
        </TaxesInfo>
        <DutyInfo>
          <span>
            Valeur en douane : <span>{result?.dutyPrice?.toFixed(2)} €</span>
          </span>
          <p>
            La valeur en douane affichée comprend la valeur de la marchandise. Les frais de
            transport d'assurance et emballage sont ensuite ajoutés pour déterminer l'assiette de
            taxation servant à calculer les droits et taxes de douane.
          </p>
        </DutyInfo>
      </TaxesContainer>
    </Container>
  )
}
