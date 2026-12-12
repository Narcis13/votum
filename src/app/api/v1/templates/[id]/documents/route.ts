import { z } from "zod";
import { apiHandler, parseJson, requireAuth } from "@/lib/auth";
import { addTemplateDocuments, filesFromForm, filesFromJson, jsonDocumentSchema } from "@/lib/templates";

const jsonSchema = z.object({ documents: z.array(jsonDocumentSchema).min(1) });

/** Adaugă documente (multipart `files` sau JSON `{ documents: [{ fileName, contentBase64 }] }`). */
export const POST = apiHandler(async (req, { params }: { params: Promise<{ id: string }> }) => {
  const ctx = await requireAuth(req);
  const { id } = await params;
  const type = req.headers.get("content-type") || "";
  const files = type.includes("multipart/form-data")
    ? await filesFromForm(await req.formData())
    : filesFromJson((await parseJson(req, jsonSchema)).documents);
  return Response.json(await addTemplateDocuments(ctx, id, files), { status: 201 });
});
