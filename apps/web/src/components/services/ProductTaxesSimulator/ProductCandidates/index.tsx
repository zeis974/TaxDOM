"use client"

import type { ResolvedCandidate } from "@taxdom/types"

import {
  Card,
  Container,
  Header,
  Label,
  List,
  Rate,
  Rates,
  ResetButton,
  Unavailable,
} from "./ProductCandidates.styled"

interface ProductCandidatesProps {
  query: string
  candidates: ResolvedCandidate[]
  onSelect: (candidate: ResolvedCandidate) => void
  onReset: () => void
}

export default function ProductCandidates({
  query,
  candidates,
  onSelect,
  onReset,
}: ProductCandidatesProps) {
  return (
    <Container>
      <Header>
        <span>TaxDOM</span>
        {candidates.length > 1 ? (
          <>
            <h2>Plusieurs produits correspondent</h2>
            <p>Choisissez celui qui décrit le mieux «&nbsp;{query}&nbsp;».</p>
          </>
        ) : (
          <>
            <h2>Est-ce le bon produit ?</h2>
            <p>Confirmez-le s'il décrit bien «&nbsp;{query}&nbsp;».</p>
          </>
        )}
      </Header>
      <List>
        {candidates.map((candidate) => (
          <Card
            key={
              candidate.source === "nomenclature" ? candidate.nomenclatureCode : candidate.productID
            }
            type="button"
            disabled={!candidate.taxes}
            onClick={() => onSelect(candidate)}
          >
            <Label>
              <strong>{candidate.label}</strong>
              <small>
                {candidate.source === "nomenclature"
                  ? `Nomenclature officielle${candidate.heading ? ` · ${candidate.heading}` : ""}`
                  : candidate.categoryName}
              </small>
            </Label>
            {candidate.taxes ? (
              <Rates>
                <Rate>
                  <span>{candidate.taxes.tva} %</span>
                  <span>TVA</span>
                </Rate>
                <Rate>
                  <span>{candidate.taxes.om} %</span>
                  <span>OM</span>
                </Rate>
                <Rate>
                  <span>{candidate.taxes.omr} %</span>
                  <span>OMR</span>
                </Rate>
              </Rates>
            ) : (
              <Unavailable>Taux non disponibles pour ce DOM</Unavailable>
            )}
          </Card>
        ))}
      </List>
      <ResetButton type="button" onClick={onReset}>
        Nouvelle recherche
      </ResetButton>
    </Container>
  )
}
