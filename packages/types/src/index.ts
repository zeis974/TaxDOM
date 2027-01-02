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
export type ConditionType = "eu" | "individual" | "amount" | "territory"
export type ConditionOperator = "lt" | "lte" | "gt" | "gte" | "eq"

export type FlowNodeData = {
  label?: string
  conditionType?: ConditionType
  operator?: ConditionOperator
  value?: number
  /** Name of the territory a `territory` condition asks about. */
  territory?: string
  fee?: number
  /** Fee for paying on delivery, when it is not the same as online. */
  onDeliveryFee?: number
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

export type EstimatedItem = {
  label: string
  price: number
  nomenclatureCode: string | null
  /** Customs duty (%) from any non-EU country, left out when it is not a plain percentage. */
  dutyRate?: number
} & (
  | {
      rateSource: "rita"
      rates: { tva: number; om: number; omr: number }
      legalBasis: { tva: string | null; om: string | null; omr: string | null }
      /** Day the rates were collected from RITA (ISO). */
      collectedOn: string | null
    }
  /** The product has no customs code: rates of its category, to flag as approximate. */
  | { rateSource: "default"; rates: { tva: number; om: number; omr: number } }
  | { rateSource: "unavailable" }
)

/** What is due on arrival in the DOM for a purchase or a gift, on top of its price. Euros. */
export type TaxEstimate = {
  goodsValue: number
  /** Goods and delivery: the value the taxes apply to. */
  customsValue: number
  /** Up to `threshold` euros of goods, delivery left out, no VAT nor octroi de mer is due. */
  exemption: { threshold: number; applies: boolean }
  /** Null when the rates of an item are unavailable. */
  taxes: { tva: number; om: number; omr: number } | null
  customsDuties:
    | { status: "none" }
    | { status: "included"; amount: number }
    /**
     * This parcel may owe duties, which `amountDue` leaves out. `flatAmount` is the flat duty on
     * small purchases: the seller owes it, and may have charged it in the price.
     */
    | { status: "not_included"; flatAmount: number | null }
  carrierFee:
    | { status: "none" }
    /**
     * No carrier given, its rules set no fee for this parcel, or duties alone are due and the
     * seller may have paid them.
     */
    | { status: "unknown" }
    /** `onDelivery` is the higher fee for paying on delivery rather than online. */
    | { status: "included"; amount: number; onDelivery: number | null }
  /** Taxes, included customs duties and carrier fee, null when `taxes` is. */
  amountDue: number | null
  items: EstimatedItem[]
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
