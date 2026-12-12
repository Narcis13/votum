import { z } from "zod";
import { apiHandler, parseJson, requireAuth } from "@/lib/auth";
import { getTemplate, setTemplateFields, templateFieldSchema } from "@/lib/templates";

type Params = { params: Promise<{ id: string }> };

export const GET = apiHandler(async (req, { params }: Params) => {
  const ctx = await requireAuth(req);
  const { id } = await params;
  return Response.json({ data: getTemplate(ctx, id).fields });
});

const bodySchema = z.object({ fields: z.array(templateFieldSchema).max(500) });

/** Înlocuiește TOATE câmpurile șablonului (coordonate în procente, origine stânga-sus, page de la 1). */
export const PUT = apiHandler(async (req, { params }: Params) => {
  const ctx = await requireAuth(req);
  const { id } = await params;
  const body = await parseJson(req, bodySchema);
  return Response.json(setTemplateFields(ctx, id, body.fields));
});
