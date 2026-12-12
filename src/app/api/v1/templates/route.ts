import { z } from "zod";
import { apiHandler, parseJson, requireAuth } from "@/lib/auth";
import {
  createTemplate,
  DEFAULT_ROLES,
  filesFromForm,
  filesFromJson,
  formJson,
  formString,
  jsonDocumentSchema,
  listTemplates,
  templateMetaSchema,
} from "@/lib/templates";

/** Listă șabloane: `?q=&archived=1&limit=50&offset=0`. */
export const GET = apiHandler(async (req) => {
  const ctx = await requireAuth(req);
  const sp = new URL(req.url).searchParams;
  return Response.json(
    listTemplates(ctx, {
      q: sp.get("q") ?? undefined,
      archived: sp.get("archived") === "1" || sp.get("archived") === "true",
      limit: Number(sp.get("limit")) || undefined,
      offset: Number(sp.get("offset")) || undefined,
    }),
  );
});

const jsonSchema = templateMetaSchema.extend({
  roles: templateMetaSchema.shape.roles.optional(),
  documents: z.array(jsonDocumentSchema).min(1, "Adaugă cel puțin un document"),
});

/**
 * Creează un șablon. Două formate:
 *  - multipart/form-data: name, description?, message?, signingOrder?, signatureLevel?,
 *    roles (JSON), tags (JSON sau „a, b”), files (unul sau mai multe fișiere)
 *  - application/json: { ...aceleași câmpuri, documents: [{ fileName, contentBase64 }] }
 * Fără `roles` → un singur rol „Semnatar” (cheia `semnatar`).
 */
export const POST = apiHandler(async (req) => {
  const ctx = await requireAuth(req);
  const type = req.headers.get("content-type") || "";
  if (type.includes("multipart/form-data")) {
    const form = await req.formData();
    const meta = templateMetaSchema.parse({
      name: formString(form, "name"),
      description: formString(form, "description"),
      message: formString(form, "message"),
      signingOrder: formString(form, "signingOrder"),
      signatureLevel: formString(form, "signatureLevel"),
      roles: formJson(form, "roles") ?? DEFAULT_ROLES,
      tags: formJson(form, "tags"),
    });
    const tpl = await createTemplate(ctx, meta, await filesFromForm(form));
    return Response.json(tpl, { status: 201 });
  }
  const body = await parseJson(req, jsonSchema);
  const { documents, ...meta } = body;
  const tpl = await createTemplate(ctx, { ...meta, roles: meta.roles ?? DEFAULT_ROLES }, filesFromJson(documents));
  return Response.json(tpl, { status: 201 });
});
