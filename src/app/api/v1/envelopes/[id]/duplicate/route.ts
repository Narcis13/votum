import { duplicateEnvelope, getEnvelopeDetail } from "@/lib/envelopes";
import { metaOf, requireAuth, route } from "@/lib/envelopes/http";

/** POST /api/v1/envelopes/:id/duplicate — întoarce noua ciornă (201). */
export const POST = route(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const ctx = await requireAuth(req);
  const { id } = await params;
  const copy = duplicateEnvelope(ctx, id, await metaOf(req));
  return Response.json(getEnvelopeDetail(ctx, copy.id), { status: 201 });
});
