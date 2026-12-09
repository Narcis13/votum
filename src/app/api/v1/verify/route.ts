import { NextResponse } from "next/server";
import { getSealIdentity } from "@/lib/pades/keystore";
import { verifyPdf } from "@/lib/verify/verify-pdf";

const MAX_BYTES = 25 * 1024 * 1024;

/**
 * Verificare publică (fără autentificare): multipart `file` (+ opțional
 * `original`) sau corp brut application/pdf. Nu se stochează nimic.
 */
export async function POST(req: Request) {
  const contentType = req.headers.get("content-type") || "";
  let pdf: Uint8Array;
  let original: Uint8Array | undefined;

  if (contentType.includes("multipart/form-data")) {
    const form = await req.formData();
    const file = form.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "file required" }, { status: 400 });
    }
    pdf = new Uint8Array(await file.arrayBuffer());
    const orig = form.get("original");
    if (orig instanceof File) original = new Uint8Array(await orig.arrayBuffer());
  } else {
    pdf = new Uint8Array(await req.arrayBuffer());
  }

  if (!pdf.length || pdf.length > MAX_BYTES) {
    return NextResponse.json({ error: "PDF lipsă sau prea mare" }, { status: 400 });
  }

  const report = await verifyPdf(pdf, {
    trustAnchorsPem: getSealIdentity().trustAnchorsPem,
    originalPdf: original,
  });
  return NextResponse.json(report);
}
