import { createFileRoute, notFound, useNavigate } from "@tanstack/react-router"
import type { TransporterFlowEdge, TransporterFlowNode } from "@taxdom/types"
import { TuyauHTTPError } from "@tuyau/core/client"
import { Suspense } from "react"
import RulesFlowEditor from "@/components/Dashboard/Transporters/RulesFlow/RulesFlowEditor"
import { FlowEditorSkeleton } from "@/components/Dashboard/Transporters/RulesFlow/Skeletons"
import { ErrorComponent } from "@/components/ErrorComponent"
import { api } from "@/lib/api"

export const Route = createFileRoute("/_dashboard-layout/transporters_/editor/$id")({
  // The canvas reads the document: only its data is loaded on the server
  ssr: "data-only",
  pendingComponent: FlowEditorSkeleton,
  pendingMs: 0,
  // The editor copies the flow into local state on mount: a flow cached by the
  // router would reopen as it was before the last save.
  gcTime: 0,
  loader: async ({ context, params }) => {
    const { id } = params

    try {
      const [transporter, rules] = await Promise.all([
        context.queryClient.ensureQueryData(api.transporters.show.queryOptions({ params: { id } })),
        // Unlike ensureQueryData, fetchQuery refetches a flow invalidated by a save.
        context.queryClient.fetchQuery(
          api.transporterRules.show.queryOptions({ params: { transporterId: id } }),
        ),
      ])

      return {
        transporter,
        flowData: {
          nodes: ((rules as Record<string, unknown>).flowNodes ?? []) as TransporterFlowNode[],
          edges: ((rules as Record<string, unknown>).flowEdges ?? []) as TransporterFlowEdge[],
        },
      }
    } catch (error) {
      if (error instanceof TuyauHTTPError && error.status === 404) {
        throw notFound()
      }
      throw error
    }
  },
  errorComponent: ErrorComponent,
  component: TransporterEditorPage,
})

function TransporterEditorPage() {
  const { id } = Route.useParams()
  const { transporter, flowData } = Route.useLoaderData()
  const navigate = useNavigate()

  return (
    <Suspense fallback={<FlowEditorSkeleton />}>
      <RulesFlowEditor
        transporterID={id}
        transporterName={transporter.transporterName}
        initialNodes={flowData.nodes}
        initialEdges={flowData.edges}
        onBack={() => navigate({ to: "/transporters" })}
      />
    </Suspense>
  )
}
