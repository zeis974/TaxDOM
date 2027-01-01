import { test } from "@japa/runner"

import { db } from "#config/database"
import { transporterFlowEdges, transporterFlowNodes, transporters } from "#database/schema"
import { createAdminSession } from "#tests/helpers/auth"
import { truncateDatabase } from "#tests/helpers/database"

const UUID_V7_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

const CONDITION_ID = "condition-1720000000000-abc"

const flowPayload = {
  nodes: [
    {
      nodeID: "start",
      nodeType: "start",
      positionX: 0,
      positionY: 0,
      nodeData: { label: "Départ" },
    },
    {
      nodeID: CONDITION_ID,
      nodeType: "condition",
      positionX: 120,
      positionY: 0,
      nodeData: { conditionType: "eu", label: "Origine UE ?" },
    },
    {
      nodeID: "fee-colissimo",
      nodeType: "fee",
      positionX: 240,
      positionY: 0,
      nodeData: { fee: 5, label: "Frais Colissimo" },
    },
  ],
  edges: [
    {
      edgeID: "edge:start-condition",
      sourceNodeID: "start",
      targetNodeID: CONDITION_ID,
      sourceHandle: "default",
    },
    {
      edgeID: "edge:condition-fee",
      sourceNodeID: CONDITION_ID,
      targetNodeID: "fee-colissimo",
      sourceHandle: "yes",
    },
  ],
}

test.group("Transporter rules", (group) => {
  group.each.setup(() => truncateDatabase())

  test("re-keys client-side node and edge ids to UUIDs", async ({ client, assert }) => {
    const [transporter] = await db
      .insert(transporters)
      .values({ transporterName: "COLISSIMO" })
      .returning()
    const session = await createAdminSession()

    const response = await client
      .post(`/v1/admin/transporters/${transporter.transporterID}/rules/flow`)
      .header("Cookie", session)
      .json(flowPayload)

    response.assertStatus(200)
    response.assertBody({ message: "Flow sauvegardé avec succès" })

    const nodes = await db.select().from(transporterFlowNodes)
    const edges = await db.select().from(transporterFlowEdges)

    assert.lengthOf(nodes, 3)
    assert.lengthOf(edges, 2)

    const nodeIDsByType = new Map(nodes.map((node) => [node.nodeType, node.nodeID]))
    for (const node of nodes) {
      assert.match(node.nodeID, UUID_V7_REGEX)
      assert.notInclude(["start", CONDITION_ID, "fee-colissimo"], node.nodeID)
    }

    const startEdge = edges.find((edge) => edge.sourceHandle === "default")
    const yesEdge = edges.find((edge) => edge.sourceHandle === "yes")

    assert.match(startEdge?.edgeID ?? "", UUID_V7_REGEX)
    assert.match(yesEdge?.edgeID ?? "", UUID_V7_REGEX)
    assert.equal(startEdge?.sourceNodeID, nodeIDsByType.get("start"))
    assert.equal(startEdge?.targetNodeID, nodeIDsByType.get("condition"))
    assert.equal(yesEdge?.sourceNodeID, nodeIDsByType.get("condition"))
    assert.equal(yesEdge?.targetNodeID, nodeIDsByType.get("fee"))
  })

  test("saves flow and rules in one call with generated rule ids", async ({ client, assert }) => {
    const [transporter] = await db
      .insert(transporters)
      .values({ transporterName: "CHRONOPOST" })
      .returning()
    const session = await createAdminSession()

    const response = await client
      .post(`/v1/admin/transporters/${transporter.transporterID}/rules`)
      .header("Cookie", session)
      .json({
        ...flowPayload,
        rules: [
          {
            minAmount: null,
            maxAmount: 400,
            isIndividual: null,
            originIsEU: true,
            fee: "5.00",
            priority: 10,
          },
        ],
      })

    response.assertStatus(200)

    const rules = await db.query.transporterFeeRules.findMany({
      where: (rules, { eq }) => eq(rules.transporterID, transporter.transporterID),
    })
    assert.lengthOf(rules, 1)
    assert.match(rules[0].ruleID, UUID_V7_REGEX)
    assert.equal(rules[0].fee, "5.00")

    const nodes = await db.select().from(transporterFlowNodes)
    assert.lengthOf(nodes, 3)
  })

  test("round-trips a flow as the dashboard editor sends it", async ({ client, assert }) => {
    const [transporter] = await db
      .insert(transporters)
      .values({ transporterName: "COLISSIMO" })
      .returning()
    const session = await createAdminSession()
    const url = `/v1/admin/transporters/${transporter.transporterID}/rules`

    const empty = await client.get(url).header("Cookie", session)
    empty.assertStatus(200)
    empty.assertBodyContains({ flowNodes: [], flowEdges: [], feeRules: [] })

    // The editor sends null for a missing handle or label, and the transporter id in every rule
    const feeID = "fee-1720000000000-1-k3j9x2a"
    const save = await client
      .post(url)
      .header("Cookie", session)
      .json({
        nodes: [
          flowPayload.nodes[0],
          {
            nodeID: feeID,
            nodeType: "fee",
            positionX: -40,
            positionY: 310,
            nodeData: { label: "Frais", fee: 8.5 },
          },
        ],
        edges: [
          {
            edgeID: `xy-edge__start-${feeID}`,
            sourceNodeID: "start",
            targetNodeID: feeID,
            sourceHandle: null,
            edgeLabel: null,
          },
        ],
        rules: [
          {
            transporterID: transporter.transporterID,
            minAmount: null,
            maxAmount: null,
            isIndividual: null,
            originIsEU: null,
            fee: "8.5",
            priority: 100,
          },
        ],
      })
    save.assertStatus(200)

    const reloaded = await client.get(url).header("Cookie", session)
    reloaded.assertStatus(200)
    const { flowNodes, flowEdges, feeRules } = reloaded.body()
    const fee = flowNodes.find((node: { nodeType: string }) => node.nodeType === "fee")
    assert.lengthOf(flowNodes, 2)
    assert.deepEqual(fee.nodeData, { label: "Frais", fee: 8.5 })
    assert.equal(fee.positionX, -40)
    assert.lengthOf(flowEdges, 1)
    assert.equal(flowEdges[0].targetNodeID, fee.nodeID)
    assert.lengthOf(feeRules, 1)
    assert.equal(feeRules[0].fee, "8.50")
  })

  test("keeps the territory and the fee on delivery", async ({ client, assert }) => {
    const [transporter] = await db
      .insert(transporters)
      .values({ transporterName: "COLISSIMO" })
      .returning()
    const common = { positionX: 0, positionY: 0 }

    const response = await client
      .post(`/v1/admin/transporters/${transporter.transporterID}/rules/flow`)
      .header("Cookie", await createAdminSession())
      .json({
        nodes: [
          {
            ...common,
            nodeType: "condition",
            nodeData: { conditionType: "territory", territory: "Guyane" },
          },
          { ...common, nodeType: "fee", nodeData: { fee: 5, onDeliveryFee: 7 } },
        ],
        edges: [],
      })

    response.assertStatus(200)
    const nodes = await db.select().from(transporterFlowNodes)
    const dataOf = (type: string) => nodes.find(({ nodeType }) => nodeType === type)?.nodeData
    assert.deepEqual(dataOf("condition"), { conditionType: "territory", territory: "GUYANE" })
    assert.deepEqual(dataOf("fee"), { fee: 5, onDeliveryFee: 7 })
  })

  test("validates nodeData against the node type", async ({ client }) => {
    const [transporter] = await db
      .insert(transporters)
      .values({ transporterName: "COLISSIMO" })
      .returning()
    const session = await createAdminSession()

    const invalidCondition = await client
      .post(`/v1/admin/transporters/${transporter.transporterID}/rules/flow`)
      .header("Cookie", session)
      .json({
        nodes: [
          {
            nodeID: "condition-1",
            nodeType: "condition",
            positionX: 0,
            positionY: 0,
            nodeData: { conditionType: "invalid" },
          },
        ],
        edges: [],
      })

    invalidCondition.assertStatus(422)
    invalidCondition.assertBodyContains({ error: { code: "VALIDATION_ERROR" } })

    const invalidFee = await client
      .post(`/v1/admin/transporters/${transporter.transporterID}/rules/flow`)
      .header("Cookie", session)
      .json({
        nodes: [
          {
            nodeID: "fee-1",
            nodeType: "fee",
            positionX: 0,
            positionY: 0,
            nodeData: { fee: 20_000 },
          },
        ],
        edges: [],
      })

    invalidFee.assertStatus(422)
    invalidFee.assertBodyContains({ error: { code: "VALIDATION_ERROR" } })
  })

  test("rejects fractional node positions", async ({ client }) => {
    const [transporter] = await db
      .insert(transporters)
      .values({ transporterName: "COLISSIMO" })
      .returning()
    const session = await createAdminSession()

    const response = await client
      .post(`/v1/admin/transporters/${transporter.transporterID}/rules/flow`)
      .header("Cookie", session)
      .json({
        nodes: [{ ...flowPayload.nodes[0], positionX: 12.5 }],
        edges: [],
      })

    response.assertStatus(422)
    response.assertBodyContains({ error: { code: "VALIDATION_ERROR" } })
  })

  test("rolls back when an edge points at an unknown client-side node", async ({
    client,
    assert,
  }) => {
    const [transporter] = await db
      .insert(transporters)
      .values({ transporterName: "COLISSIMO" })
      .returning()
    const session = await createAdminSession()

    const response = await client
      .post(`/v1/admin/transporters/${transporter.transporterID}/rules/flow`)
      .header("Cookie", session)
      .json({
        nodes: flowPayload.nodes,
        edges: [{ sourceNodeID: "start", targetNodeID: "fee-unknown" }],
      })

    response.assertStatus(400)
    response.assertBodyContains({ error: { code: "BAD_REQUEST" } })

    const nodes = await db.select().from(transporterFlowNodes)
    assert.lengthOf(nodes, 0)
  })
})
