import { getAttachmentFile } from "@/lib/envelopes";
import { fileResponse, requireAuth, route } from "@/lib/envelopes/http";

/** GET /api/v1/envelopes/:id/attachments/:attachmentId — fișier încărcat de un semnatar. */
export const GET = route(async (req: Request, { params }: { params: Promise<{ id: string; attachmentId: string }> }) => {
  const ctx = await requireAuth(req);
  const { id, attachmentId } = await params;
  const file = getAttachmentFile(ctx, id, attachmentId);
  return fileResponse(file.buffer, file.mimeType, file.disposition);
});
