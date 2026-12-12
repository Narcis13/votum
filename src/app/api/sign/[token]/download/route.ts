import { getSignerSealedPdf } from "@/lib/envelopes";
import { limit, metaOf, pdfResponse, route } from "@/lib/envelopes/http";

/** GET /api/sign/:token/download — PDF-ul final sigilat (după ce toți au semnat). */
export const GET = route(async (req: Request, { params }: { params: Promise<{ token: string }> }) => {
  const { token } = await params;
  limit(req, "download", 30, 60_000, token);
  const file = getSignerSealedPdf(token, await metaOf(req));
  return pdfResponse(file.buffer, file.disposition);
});
