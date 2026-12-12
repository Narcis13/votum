import { addSigner, getEnvelopeDetail } from "@/lib/envelopes";
import { metaOf, readJson, requireAuth, route } from "@/lib/envelopes/http";

/** POST /api/v1/envelopes/:id/signers — adaugă un semnatar (ciornă sau după trimitere). */
export const POST = route(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const ctx = await requireAuth(req);
  const { id } = await params;
  await addSigner(ctx, id, await readJson(req), await metaOf(req));
  return Response.json(getEnvelopeDetail(ctx, id), { status: 201 });
});
