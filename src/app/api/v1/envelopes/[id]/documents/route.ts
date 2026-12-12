import { addDocuments, getEnvelopeDetail } from "@/lib/envelopes";
import { documentsFromJson, filesFromForm, metaOf, readJson, requireAuth, route } from "@/lib/envelopes/http";

/** POST /api/v1/envelopes/:id/documents — multipart `files` sau JSON `documents: [{ fileName, contentBase64 }]`. */
export const POST = route(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const ctx = await requireAuth(req);
  const { id } = await params;
  const docs = (req.headers.get("content-type") || "").includes("multipart/form-data")
    ? await filesFromForm(await req.formData())
    : documentsFromJson(await readJson(req));
  await addDocuments(ctx, id, docs, await metaOf(req));
  return Response.json(getEnvelopeDetail(ctx, id), { status: 201 });
});
