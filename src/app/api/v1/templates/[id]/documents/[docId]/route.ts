import fs from "fs";
import { Readable } from "stream";
import { apiHandler, requireAuth } from "@/lib/auth";
import { getTemplateDocumentFile, removeTemplateDocument } from "@/lib/templates";

type Params = { params: Promise<{ id: string; docId: string }> };

/** PDF-ul documentului (normalizat). `?download=1` → attachment. */
export const GET = apiHandler(async (req, { params }: Params) => {
  const ctx = await requireAuth(req);
  const { id, docId } = await params;
  const file = getTemplateDocumentFile(ctx, id, docId);
  const download = new URL(req.url).searchParams.get("download") === "1";
  const stream = Readable.toWeb(fs.createReadStream(file.path)) as ReadableStream;
  return new Response(stream, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Length": String(fs.statSync(file.path).size),
      "Content-Disposition": `${download ? "attachment" : "inline"}; filename*=UTF-8''${encodeURIComponent(file.fileName)}`,
      "Cache-Control": "private, no-store",
    },
  });
});

/** Elimină documentul (și câmpurile de pe el). Șablonul păstrează minimum un document. */
export const DELETE = apiHandler(async (req, { params }: Params) => {
  const ctx = await requireAuth(req);
  const { id, docId } = await params;
  return Response.json(removeTemplateDocument(ctx, id, docId));
});
