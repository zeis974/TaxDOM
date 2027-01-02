import { test } from "@japa/runner"
import type { FlowNodeData, TransporterFlowEdge, TransporterFlowNode } from "@taxdom/types"

import { carrierFee, exemptionThreshold } from "#services/ParcelTaxRules"

const PARCEL = { amount: 100, isIndividual: true, originIsEU: true, territory: "REUNION" }

function node(nodeID: string, nodeData: FlowNodeData = {}): TransporterFlowNode {
  const nodeType = nodeData.conditionType ? "condition" : nodeID === "start" ? "start" : "fee"
  return { nodeID, nodeType, nodeData, transporterID: "t", positionX: 0, positionY: 0 }
}

/** "start>condition" or "condition:yes>fee" */
function edge(link: string): TransporterFlowEdge {
  const [, sourceNodeID, handle, targetNodeID] = /^(\w+)(?::(\w+))?>(\w+)$/.exec(link) ?? []
  const sourceHandle = (handle ?? null) as TransporterFlowEdge["sourceHandle"]
  return {
    edgeID: link,
    sourceNodeID,
    targetNodeID,
    sourceHandle,
    transporterID: "t",
    edgeLabel: null,
  }
}

/** A single condition, 1 € when it is met and 2 € when it is not. */
function feeWhen(condition: FlowNodeData, parcel: Partial<typeof PARCEL> = {}) {
  return carrierFee(
    [node("start"), node("condition", condition), node("met", { fee: 1 }), node("not", { fee: 2 })],
    ["start>condition", "condition:yes>met", "condition:no>not"].map(edge),
    { ...PARCEL, ...parcel },
  )?.amount
}

test.group("Exemption threshold", () => {
  test("depends on the kind of parcel and where it comes from", ({ assert }) => {
    const settings = {
      purchaseExemption: 1,
      euGiftExemption: 2,
      nonEuGiftExemption: 3,
      lowValueLimit: 4,
      lowValueDuty: 5,
    }
    assert.equal(exemptionThreshold({ isGift: false, isEU: true }, settings), 1)
    assert.equal(exemptionThreshold({ isGift: false, isEU: false }, settings), 1)
    assert.equal(exemptionThreshold({ isGift: true, isEU: true }, settings), 2)
    assert.equal(exemptionThreshold({ isGift: true, isEU: false }, settings), 3)
  })
})

test.group("Carrier fee", () => {
  test("follows the answer to each kind of condition", ({ assert }) => {
    assert.equal(feeWhen({ conditionType: "eu" }), 1)
    assert.equal(feeWhen({ conditionType: "eu" }, { originIsEU: false }), 2)
    assert.equal(feeWhen({ conditionType: "individual" }), 1)
    assert.equal(feeWhen({ conditionType: "individual" }, { isIndividual: false }), 2)
    assert.equal(feeWhen({ conditionType: "territory", territory: "REUNION" }), 1)
    assert.equal(feeWhen({ conditionType: "territory", territory: "GUYANE" }), 2)
  })

  test("tells the comparisons apart on the exact amount", ({ assert }) => {
    const at100 = (operator: FlowNodeData["operator"]) =>
      feeWhen({ conditionType: "amount", operator, value: 100 })

    assert.equal(at100("lt"), 2)
    assert.equal(at100("lte"), 1)
    assert.equal(at100("gt"), 2)
    assert.equal(at100("gte"), 1)
    assert.equal(at100("eq"), 1)
  })

  test("tells a free service from an unknown fee", ({ assert }) => {
    const free = [node("start"), node("free", { fee: 0, onDeliveryFee: 3 })]
    assert.deepEqual(carrierFee(free, [edge("start>free")], PARCEL), { amount: 0, onDelivery: 3 })

    // No flow, nothing linked, an amount never filled in
    assert.isNull(carrierFee([], [], PARCEL))
    assert.isNull(carrierFee(free, [], PARCEL))
    assert.isNull(carrierFee([node("start"), node("fee")], [edge("start>fee")], PARCEL))
  })

  test("knows no fee past an unfinished condition", ({ assert }) => {
    assert.isUndefined(feeWhen({ conditionType: "amount" }))
    assert.isUndefined(feeWhen({ conditionType: "territory" }))

    const nodes = [
      node("start"),
      node("condition", { conditionType: "eu" }),
      node("fee", { fee: 1 }),
    ]
    const edges = ["start>condition", "condition:no>fee"].map(edge)
    assert.isNull(carrierFee(nodes, edges, PARCEL))
  })

  test("gets out of a loop", ({ assert }) => {
    const nodes = [
      node("start"),
      node("a", { conditionType: "eu" }),
      node("b", { conditionType: "individual" }),
    ]
    assert.isNull(carrierFee(nodes, ["start>a", "a:yes>b", "b:yes>a"].map(edge), PARCEL))
  })
})
