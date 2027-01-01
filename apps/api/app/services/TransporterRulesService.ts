import type { TransporterFlowEdge, TransporterFlowNode } from "@taxdom/types"
import { and, eq, type InferSelectModel } from "drizzle-orm"
import type { NodePgDatabase } from "drizzle-orm/node-postgres"
import { v7 as uuidv7 } from "uuid"

import type * as schema from "#database/schema"
import {
  transporterFeeRules,
  transporterFlowEdges,
  transporterFlowNodes,
  transporters,
} from "#database/schema"
import { BadRequestError, NotFoundError } from "#exceptions/ServiceErrors"
import { type CarrierFee, carrierFee, type FeeParcel } from "#services/ParcelTaxRules"

type DB = NodePgDatabase<typeof schema>

type Tx = Parameters<Parameters<DB["transaction"]>[0]>[0]

export type FlowNodeInput = {
  nodeID?: string
  nodeType: "start" | "condition" | "fee"
  positionX: number
  positionY: number
  nodeData?: Record<string, unknown>
}

export type FlowEdgeInput = {
  edgeID?: string
  sourceNodeID: string
  targetNodeID: string
  sourceHandle?: "yes" | "no" | "default"
  edgeLabel?: string
}

export type FeeRuleInput = {
  ruleID?: string
  minAmount: number | null
  maxAmount: number | null
  isIndividual: boolean | null
  originIsEU: boolean | null
  fee: string
  priority: number
}

export type TransporterRulesResult = {
  transporterID: string
  transporterName: string
  flowNodes: InferSelectModel<typeof transporterFlowNodes>[]
  flowEdges: InferSelectModel<typeof transporterFlowEdges>[]
  feeRules: InferSelectModel<typeof transporterFeeRules>[]
}

export class TransporterRulesService {
  constructor(private db: DB) {}

  private async assertTransporterExists(transporterId: string): Promise<string> {
    const transporter = await this.db.query.transporters.findFirst({
      where: eq(transporters.transporterID, transporterId),
    })

    if (!transporter) {
      throw new NotFoundError("Transporteur introuvable")
    }

    return transporter.transporterName
  }

  /**
   * Get all flow data (nodes, edges, and rules) for a transporter.
   */
  async findByTransporterId(transporterId: string): Promise<TransporterRulesResult> {
    const transporterName = await this.assertTransporterExists(transporterId)

    const [nodes, edges, rules] = await Promise.all([
      this.db.query.transporterFlowNodes.findMany({
        where: eq(transporterFlowNodes.transporterID, transporterId),
      }),
      this.db.query.transporterFlowEdges.findMany({
        where: eq(transporterFlowEdges.transporterID, transporterId),
      }),
      this.db.query.transporterFeeRules.findMany({
        where: eq(transporterFeeRules.transporterID, transporterId),
        orderBy: (rules, { desc }) => [desc(rules.priority)],
      }),
    ])

    return {
      transporterID: transporterId,
      transporterName,
      flowNodes: nodes,
      flowEdges: edges,
      feeRules: rules,
    }
  }

  /**
   * What a transporter charges for a parcel, read from the flow drawn in the dashboard. Null when
   * it is not offered in the simulators, or when its flow sets no fee for this parcel.
   */
  async resolveFee(transporterName: string, parcel: FeeParcel): Promise<CarrierFee | null> {
    const transporter = await this.db.query.transporters.findFirst({
      where: and(
        eq(transporters.transporterName, transporterName.toUpperCase()),
        eq(transporters.available, true),
      ),
      columns: { transporterID: true },
      with: { flowNodes: true, flowEdges: true },
    })
    if (!transporter) return null

    return carrierFee(
      transporter.flowNodes as TransporterFlowNode[],
      transporter.flowEdges as TransporterFlowEdge[],
      parcel,
    )
  }

  /**
   * Save flow data (nodes and edges) for a transporter.
   * This will replace all existing nodes and edges.
   */
  async saveFlow(
    transporterId: string,
    nodes: FlowNodeInput[],
    edges: FlowEdgeInput[],
  ): Promise<void> {
    await this.assertTransporterExists(transporterId)

    await this.db.transaction(async (tx) => {
      await this.clearFlow(tx, transporterId)
      await this.insertFlow(tx, transporterId, nodes, edges)
    })
  }

  /**
   * Save fee rules for a transporter.
   * This will replace all existing rules.
   */
  async saveRules(transporterId: string, rules: FeeRuleInput[]): Promise<void> {
    await this.assertTransporterExists(transporterId)

    await this.db.transaction(async (tx) => {
      await this.clearRules(tx, transporterId)
      await this.insertRules(tx, transporterId, rules)
    })
  }

  /**
   * Save both flow and rules at once (convenience method).
   */
  async saveAll(
    transporterId: string,
    nodes: FlowNodeInput[],
    edges: FlowEdgeInput[],
    rules: FeeRuleInput[],
  ): Promise<void> {
    await this.assertTransporterExists(transporterId)

    await this.db.transaction(async (tx) => {
      await this.clearFlow(tx, transporterId)
      await this.clearRules(tx, transporterId)
      await this.insertFlow(tx, transporterId, nodes, edges)
      await this.insertRules(tx, transporterId, rules)
    })
  }

  private async clearFlow(tx: Tx, transporterId: string): Promise<void> {
    await tx
      .delete(transporterFlowEdges)
      .where(eq(transporterFlowEdges.transporterID, transporterId))
    await tx
      .delete(transporterFlowNodes)
      .where(eq(transporterFlowNodes.transporterID, transporterId))
  }

  private async clearRules(tx: Tx, transporterId: string): Promise<void> {
    await tx.delete(transporterFeeRules).where(eq(transporterFeeRules.transporterID, transporterId))
  }

  /**
   * Inserts the flow with server-generated UUIDs. The dashboard uses client-side
   * ids ("start", "fee-colissimo", …), so every node is re-keyed and the
   * client-id → new-id mapping resolves the edges.
   */
  private async insertFlow(
    tx: Tx,
    transporterId: string,
    nodes: FlowNodeInput[],
    edges: FlowEdgeInput[],
  ): Promise<void> {
    const idMapping = new Map<string, string>()

    if (nodes.length > 0) {
      const nodesToInsert = nodes.map((node) => {
        const nodeID = uuidv7()
        if (node.nodeID) {
          idMapping.set(node.nodeID, nodeID)
        }
        return {
          nodeID,
          transporterID: transporterId,
          nodeType: node.nodeType,
          positionX: node.positionX,
          positionY: node.positionY,
          nodeData: node.nodeData ?? {},
        }
      })
      await tx.insert(transporterFlowNodes).values(nodesToInsert)
    }

    if (edges.length > 0) {
      const edgesToInsert = edges.map((edge) => {
        const sourceNodeID = idMapping.get(edge.sourceNodeID)
        const targetNodeID = idMapping.get(edge.targetNodeID)

        if (!sourceNodeID) {
          throw new BadRequestError(
            `Edge references non-existent source node: ${edge.sourceNodeID}`,
          )
        }
        if (!targetNodeID) {
          throw new BadRequestError(
            `Edge references non-existent target node: ${edge.targetNodeID}`,
          )
        }

        return {
          edgeID: uuidv7(),
          transporterID: transporterId,
          sourceNodeID,
          targetNodeID,
          sourceHandle: edge.sourceHandle ?? null,
          edgeLabel: edge.edgeLabel ?? null,
        }
      })
      await tx.insert(transporterFlowEdges).values(edgesToInsert)
    }
  }

  private async insertRules(tx: Tx, transporterId: string, rules: FeeRuleInput[]): Promise<void> {
    if (rules.length === 0) return

    const rulesToInsert = rules.map((rule) => ({
      ruleID: uuidv7(),
      transporterID: transporterId,
      minAmount: rule.minAmount !== null ? String(rule.minAmount) : null,
      maxAmount: rule.maxAmount !== null ? String(rule.maxAmount) : null,
      isIndividual: rule.isIndividual,
      originIsEU: rule.originIsEU,
      fee: rule.fee,
      priority: rule.priority,
    }))
    await tx.insert(transporterFeeRules).values(rulesToInsert)
  }
}
