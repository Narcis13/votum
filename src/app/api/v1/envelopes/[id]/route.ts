import { deleteDraft, getEnvelopeDetail, updateEnvelope, type DraftPatch } from "@/lib/envelopes";
import { metaOf, readJson, requireAuth, route } from "@/lib/envelopes/http";

type Ctx = { params: Promise<{ id: string }> };

/** GET /api/v1/envelopes/:id — detaliu complet (documente, semnatari, câmpuri, audit, mesaje). */
export const GET = route(async (req: Request, { params }: Ctx) => {
  const ctx = await requireAuth(req);
  const { id } = await params;
  return Response.json(getEnvelopeDetail(ctx, id));
});

/** PATCH /api/v1/envelopes/:id — modifică ciorna (după trimitere: doar `tags`). */
export const PATCH = route(async (req: Request, { params }: Ctx) => {
  const ctx = await requireAuth(req);
  const { id } = await params;
  const body = await readJson(req);
  await updateEnvelope(ctx, id, body as DraftPatch, await metaOf(req));
  return Response.json(getEnvelopeDetail(ctx, id));
});

/** DELETE /api/v1/envelopes/:id — doar ciorne. */
export const DELETE = route(async (req: Request, { params }: Ctx) => {
  const ctx = await requireAuth(req);
  const { id } = await params;
  return Response.json(deleteDraft(ctx, id));
});
