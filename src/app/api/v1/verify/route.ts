import { getSealIdentity } from "@/lib/pades/keystore";
import { verifyPdf } from "@/lib/verify/verify-pdf";
import { limit, route } from "@/lib/envelopes/http";

const MAX_BYTES = 30 * 1024 * 1024;

/**
 * POST /api/v1/verify — verificare publică (fără autentificare): multipart `file`
 * (+ opțional `original`) sau corp brut application/pdf. Nu se stochează nimic.
 */
export const POST = route(async (req: Request) => {
  limit(req, "verify", 30, 60_000);
  const contentType = req.headers.get("content-type") || "";
  let pdf: Uint8Array;
  let original: Uint8Array | undefined;
  if (contentType.includes("multipart/form-data")) {
    const form = await req.formData();
    const file = form.get("file");
    if (!file || typeof file === "string") {
      return Response.json({ error: "Lipsește fișierul (câmpul file)", code: "invalid_request" }, { status: 400 });
    }
    pdf = new Uint8Array(await (file as File).arrayBuffer());
    const orig = form.get("original");
    if (orig && typeof orig !== "string") original = new Uint8Array(await (orig as File).arrayBuffer());
  } else {
    pdf = new Uint8Array(await req.arrayBuffer());
  }
  if (!pdf.length || pdf.length > MAX_BYTES) {
    return Response.json({ error: "PDF lipsă sau prea mare (max 30 MB)", code: "invalid_request" }, { status: 400 });
  }
  const report = await verifyPdf(pdf, { trustAnchorsPem: getSealIdentity().trustAnchorsPem, originalPdf: original });
  return Response.json(report);
});
