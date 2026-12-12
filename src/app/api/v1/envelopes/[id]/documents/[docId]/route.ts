import { getEnvelopeDetail, getOriginalDocument, removeDocument } from "@/lib/envelopes";
import { metaOf, pdfResponse, requireAuth, route } from "@/lib/envelopes/http";

type Ctx = { params: Promise<{ id: string; docId: string }> };

/** GET /api/v1/envelopes/:id/documents/:docId — PDF-ul original (normalizat), pentru previzualizare. */
export const GET = route(async (req: Request, { params }: Ctx) => {
  const ctx = await requireAuth(req);
  const { id, docId } = await params;
  const doc = getOriginalDocument(ctx, id, docId);
  return pdfResponse(doc.buffer, doc.disposition);
});

/** DELETE /api/v1/envelopes/:id/documents/:docId — doar în ciornă. */
export const DELETE = route(async (req: Request, { params }: Ctx) => {
  const ctx = await requireAuth(req);
  const { id, docId } = await params;
  removeDocument(ctx, id, docId, await metaOf(req));
  return Response.json(getEnvelopeDetail(ctx, id));
});
