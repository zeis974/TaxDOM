/** Flag lookup lives in its own module, reached through the package's
 * `./countryFlags` subpath: a `.js` relative import would break Next's bundler. */
export * from "@taxdom/types/countryFlags"
export * from "@taxdom/types/displayNames"

export type Origin = {
  originID: string
  name: string
  available: boolean
  isEU: boolean
}

export type Territory = {
  territoryID: string
  territoryName: string
  available: boolean
}

export type Transporter = {
  transporterID: string
  transporterName: string
  available: boolean
}

export type TransporterFeeRule = {
  ruleID: string
  transporterID: string
  minAmount: number | null
  maxAmount: number | null
  isIndividual: boolean | null
  originIsEU: boolean | null
  fee: string
  priority: number
  createdAt?: Date
  updatedAt?: Date
}

export type FlowNodeType = "start" | "condition" | "fee"
export type ConditionType = "eu" | "individual" | "amount"
export type ConditionOperator = "lt" | "lte" | "gt" | "gte" | "eq"

export type FlowNodeData = {
  label?: string
  conditionType?: ConditionType
  operator?: ConditionOperator
  value?: number | boolean
  fee?: number
}

export type TransporterFlowNode = {
  nodeID: string
  transporterID: string
  nodeType: FlowNodeType
  positionX: number
  positionY: number
  nodeData: FlowNodeData
}

export type FlowEdgeHandle = "yes" | "no" | "default"

export type TransporterFlowEdge = {
  edgeID: string
  transporterID: string
  sourceNodeID: string
  targetNodeID: string
  sourceHandle: FlowEdgeHandle | null
  edgeLabel: string | null
}

export type TransporterWithRules = Transporter & {
  feeRules: TransporterFeeRule[]
  flowNodes: TransporterFlowNode[]
  flowEdges: TransporterFlowEdge[]
}

/**
 * Amounts in euros the taxes of a parcel depend on, set by law. They live in the database and are
 * edited through the admin API: the code holds no default for them.
 */
export type TaxSettings = {
  /** Value of goods up to which a purchase owes no VAT nor octroi de mer. */
  purchaseExemption: number
  /** Same for a gift between individuals sent from the EU. */
  euGiftExemption: number
  /** Same for a gift from outside the EU, customs duties included. */
  nonEuGiftExemption: number
  /** Up to this value of goods, a flat duty replaces the normal one on non-EU purchases. */
  lowValueLimit: number
  /** That flat duty, per category of goods. The seller or the carrier owes it, not the buyer. */
  lowValueDuty: number
}

export type TaxSetting = {
  key: keyof TaxSettings
  /** Null when it was never set: nothing that depends on it can be computed until it is. */
  amount: number | null
}

export type Category = {
  categoryID: string
  categoryName: string
  taxID: string
  relatedProducts: number
  nomenclatureCode?: string | null
  taxes?: {
    tva: number
    om: number
    omr: number
  }
}

export type Product = {
  productID: string
  productName: string
  category: {
    categoryID: string
    categoryName: string
  }
  tax: {
    taxID: string
    tva: number
    om: number
    omr: number
  }
  nomenclatureCode?: string | null
  createdAt: Date
  updatedAt: Date
}

export type SelectOption = {
  name: string
  value?: string
  available?: boolean
  isEU?: boolean
  /** ISO 3166-1 alpha-2 code (lowercase) used to display the flag. */
  flag?: string
}

export type ProductTaxesSimulatorResult = {
  product: string
  /** Heading of an official line, whose own wording may not say which product it is. */
  heading?: string | null
  taxes: {
    tva: number
    om: number
    omr: number
  }
}

export type NomenclatureTaxesResult = ProductTaxesSimulatorResult & {
  nomenclatureCode: string
  taxesAvailable: boolean
}

type CandidateRates = {
  tva: number
  om: number
  omr: number
}

/** What to choose from: a product of the catalogue, or a line of the official nomenclature. */
export type ResolvedCandidate = { label: string } & (
  | {
      source: "catalogue"
      productID: string
      categoryName: string
      /** Missing when the rates are not available in the territory. */
      taxes?: CandidateRates
    }
  | {
      source: "nomenclature"
      nomenclatureCode: string
      /** Official heading the line belongs to */
      heading: string | null
      taxes: CandidateRates
    }
)

export type ResolveProductTaxesResult = {
  query: string
  /** Set when the search was recorded, to tell which candidate the visitor picks. */
  searchID?: string
  resolvedLabel?: string
  // Set when the input resolves to a single product. `resolvedLabel` without it means the
  // product is known but its rates are not available in the territory.
  taxes?: {
    tva: number
    om: number
    omr: number
  }
  // Set when several products match; each carries its own taxes so the user can
  // pick client-side without another round-trip.
  candidates: ResolvedCandidate[]
}

/** A search the catalogue did not recognise, for an administrator to give it a customs code. */
export type ProductSearch = {
  searchID: string
  text: string
  searchCount: number
  status: "pending" | "validated" | "ignored"
  /** Nomenclature prefixes confirmed for it. */
  codes: string[]
  lastSeenAt: string
  /** What visitors picked, most picked first. */
  clicks: { label: string; clicks: number }[]
  /** Prefixes already confirmed, then those the product index finds. */
  suggestions: { prefix: string; heading: string; description: string | null }[]
}

export type ParcelSimulatorResult = {
  carrierFee: number
  dutyPrice: number
  totalTaxes: number
  /** Euros charged per tax, rounded: with `carrierFee` they add up to `totalTaxes`. */
  amounts: {
    om: number
    omr: number
    tva: number
  }
  taxes: {
    applicable: "yes" | "no" | "maybe"
    om: number
    omr: number
    tva: number
  }
  taxesInfo: {
    applicable: "yes" | "no" | "maybe"
    privateCustomer: boolean
  }
  products: {
    name: string
    price: number
  }[]
}
