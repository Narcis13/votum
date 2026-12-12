import { getSignerDocument } from "@/lib/envelopes";
import { limit, pdfResponse, route } from "@/lib/envelopes/http";

/** GET /api/sign/:token/documents/:docId — PDF-ul original (application/pdf). */
export const GET = route(async (req: Request, { params }: { params: Promise<{ token: string; docId: string }> }) => {
  const { token, docId } = await params;
  limit(req, "document", 120, 60_000, token);
  const doc = getSignerDocument(token, docId);
  return pdfResponse(doc.buffer, doc.disposition);
});
