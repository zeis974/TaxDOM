import type {
  ConditionOperator,
  FlowNodeData,
  TaxSettings,
  TransporterFlowEdge,
  TransporterFlowNode,
} from "@taxdom/types"

/**
 * Tells which threshold or fee a parcel falls under. The amounts themselves are data: thresholds
 * come from `tax_settings`, carrier fees from the flows drawn in the dashboard. Never write one
 * here. Their sources are in `docs/TAX_RULES.md`.
 */

export function exemptionThreshold(
  { isGift, isEU }: { isGift: boolean; isEU: boolean },
  settings: TaxSettings,
): number {
  if (!isGift) return settings.purchaseExemption
  return isEU ? settings.euGiftExemption : settings.nonEuGiftExemption
}

/** What the conditions of a carrier's flow can ask about a parcel. */
export type FeeParcel = {
  /** Goods and delivery, in euros. */
  amount: number
  /** Whether the recipient is an individual. */
  isIndividual: boolean
  originIsEU: boolean
  territory: string
}

export type CarrierFee = { amount: number; onDelivery: number | null }

const COMPARISONS: Record<ConditionOperator, (amount: number, value: number) => boolean> = {
  lt: (amount, value) => amount < value,
  lte: (amount, value) => amount <= value,
  gt: (amount, value) => amount > value,
  gte: (amount, value) => amount >= value,
  eq: (amount, value) => amount === value,
}

/** Null when the condition was left incomplete in the dashboard. */
function meetsCondition(data: FlowNodeData, parcel: FeeParcel): boolean | null {
  switch (data.conditionType) {
    case "eu":
      return parcel.originIsEU
    case "individual":
      return parcel.isIndividual
    case "territory":
      return data.territory ? data.territory === parcel.territory : null
    case "amount":
      if (!data.operator || data.value === undefined) return null
      return COMPARISONS[data.operator](parcel.amount, data.value)
    default:
      return null
  }
}

/**
 * Follows a carrier's flow from its start to a fee. Null when it leads to none: a missing or
 * unfinished flow says nothing about the fee, which is not the same as a fee of 0 €.
 */
export function carrierFee(
  nodes: TransporterFlowNode[],
  edges: TransporterFlowEdge[],
  parcel: FeeParcel,
): CarrierFee | null {
  const visited = new Set<string>()
  let node = nodes.find(({ nodeType }) => nodeType === "start")

  // The editor lets nodes be linked in a loop
  while (node && !visited.has(node.nodeID)) {
    const { nodeID, nodeType, nodeData } = node
    visited.add(nodeID)

    if (nodeType === "fee") {
      if (nodeData.fee === undefined) return null
      return { amount: nodeData.fee, onDelivery: nodeData.onDeliveryFee ?? null }
    }

    const leaving = edges.filter(({ sourceNodeID }) => sourceNodeID === nodeID)
    let next = leaving.at(0)
    if (nodeType === "condition") {
      const isMet = meetsCondition(nodeData, parcel)
      if (isMet === null) return null
      next = leaving.find(({ sourceHandle }) => sourceHandle === (isMet ? "yes" : "no"))
    }
    node = nodes.find((candidate) => candidate.nodeID === next?.targetNodeID)
  }

  return null
}
