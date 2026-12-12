import { getEnvelopeDetail, voidEnvelope } from "@/lib/envelopes";
import { metaOf, readJson, requireAuth, route } from "@/lib/envelopes/http";

/** POST /api/v1/envelopes/:id/void — `{ reason }` */
export const POST = route(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const ctx = await requireAuth(req);
  const { id } = await params;
  const body = await readJson(req);
  await voidEnvelope(ctx, id, String(body.reason ?? ""), await metaOf(req));
  return Response.json(getEnvelopeDetail(ctx, id));
});
