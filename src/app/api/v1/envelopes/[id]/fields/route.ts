import { getEnvelopeDetail, replaceFields } from "@/lib/envelopes";
import { metaOf, readJson, requireAuth, route } from "@/lib/envelopes/http";

/** PUT /api/v1/envelopes/:id/fields — `{ fields: [...] }` înlocuiește toate câmpurile ciornei. */
export const PUT = route(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const ctx = await requireAuth(req);
  const { id } = await params;
  const body = await readJson(req);
  replaceFields(ctx, id, body.fields ?? [], await metaOf(req));
  return Response.json(getEnvelopeDetail(ctx, id));
});
