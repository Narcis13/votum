import { getEnvelopeDetail, sendEnvelope } from "@/lib/envelopes";
import { metaOf, requireAuth, route } from "@/lib/envelopes/http";

/** POST /api/v1/envelopes/:id/send */
export const POST = route(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const ctx = await requireAuth(req);
  const { id } = await params;
  await sendEnvelope(ctx, id, await metaOf(req));
  return Response.json(getEnvelopeDetail(ctx, id));
});
