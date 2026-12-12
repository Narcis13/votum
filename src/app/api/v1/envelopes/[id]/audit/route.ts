import { getOrgEnvelope } from "@/lib/envelopes";
import { serializeAudit } from "@/lib/envelopes/serialize";
import { verifyAuditTrail } from "@/lib/audit";
import { requireAuth, route } from "@/lib/envelopes/http";

/** GET /api/v1/envelopes/:id/audit — jurnalul înlănțuit + verificarea lanțului. */
export const GET = route(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const ctx = await requireAuth(req);
  const { id } = await params;
  const env = getOrgEnvelope(ctx.org.id, id);
  return Response.json({
    envelopeId: env.id,
    chain: verifyAuditTrail(env.id),
    events: serializeAudit(env.id),
  });
});
