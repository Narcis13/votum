import { getSealedPdf } from "@/lib/envelopes";
import { metaOf, pdfResponse, requireAuth, route } from "@/lib/envelopes/http";

/** GET /api/v1/envelopes/:id/download — PDF-ul final sigilat. */
export const GET = route(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const ctx = await requireAuth(req);
  const { id } = await params;
  const file = getSealedPdf(ctx, id, await metaOf(req));
  return pdfResponse(file.buffer, file.disposition, file.sha256 ? { "X-DeAcord-SHA256": file.sha256 } : {});
});
