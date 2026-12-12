import { uploadSignerAttachment } from "@/lib/envelopes";
import { ApiError } from "@/lib/auth";
import { limit, metaOf, route } from "@/lib/envelopes/http";

/** POST /api/sign/:token/attachments — multipart `file` + `fieldId` (PDF/JPG/PNG, max 10 MB). */
export const POST = route(async (req: Request, { params }: { params: Promise<{ token: string }> }) => {
  const { token } = await params;
  limit(req, "attachment", 20, 10 * 60_000, token);
  if (!(req.headers.get("content-type") || "").includes("multipart/form-data")) {
    throw new ApiError(400, "Trimite fișierul ca multipart/form-data (câmpurile file și fieldId)", "invalid_request");
  }
  const form = await req.formData();
  const file = form.get("file");
  const fieldId = form.get("fieldId");
  if (!file || typeof file === "string") throw new ApiError(400, "Lipsește fișierul (câmpul file)", "invalid_request");
  if (typeof fieldId !== "string" || !fieldId) throw new ApiError(400, "Lipsește fieldId", "invalid_request");
  const f = file as File;
  const result = await uploadSignerAttachment(
    token,
    fieldId,
    { fileName: f.name || "anexa", buffer: Buffer.from(await f.arrayBuffer()) },
    await metaOf(req),
  );
  return Response.json(result, { status: 201 });
});
