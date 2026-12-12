import { remindEnvelope } from "@/lib/envelopes";
import { metaOf, readJson, requireAuth, route } from "@/lib/envelopes/http";

/** POST /api/v1/envelopes/:id/remind — `{ signerId? }` (fără signerId: toți cei la rând). */
export const POST = route(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const ctx = await requireAuth(req);
  const { id } = await params;
  const body = await readJson(req);
  const signerId = typeof body.signerId === "string" && body.signerId ? body.signerId : undefined;
  const results = await remindEnvelope(ctx, id, signerId, await metaOf(req));
  return Response.json({ results });
});
