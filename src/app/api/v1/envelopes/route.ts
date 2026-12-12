import { createEnvelope, getEnvelopeDetail, listEnvelopes, type EnvelopeInput } from "@/lib/envelopes";
import { documentsFromJson, filesFromForm, metaOf, readJson, requireAuth, route } from "@/lib/envelopes/http";
import { ApiError } from "@/lib/auth";

/** GET /api/v1/envelopes?q=&status=sent,completed&tag=&page=1&pageSize=20&sort=created_desc */
export const GET = route(async (req: Request) => {
  const ctx = await requireAuth(req);
  const sp = new URL(req.url).searchParams;
  const query = Object.fromEntries(
    ["q", "status", "tag", "page", "pageSize", "sort"].flatMap((k) => (sp.get(k) ? [[k, sp.get(k)!]] : [])),
  );
  return Response.json(listEnvelopes(ctx, query));
});

function parseJsonField(value: FormDataEntryValue | null, name: string) {
  if (value === null || value === "") return undefined;
  try {
    return JSON.parse(String(value));
  } catch {
    throw new ApiError(400, `Câmpul „${name}” trebuie să fie JSON valid`, "invalid_json");
  }
}

/**
 * POST /api/v1/envelopes
 *  - multipart/form-data: fișiere în `files` (repetat) + `data` (JSON cu restul
 *    câmpurilor) SAU câmpuri individuale (title, message, signers, fields, tags,
 *    signingOrder, signatureLevel, reminderDays, expiresInDays, redirectUrl, send);
 *  - application/json: `documents: [{ fileName, contentBase64 }]` + restul câmpurilor.
 * Implicit creează o ciornă; `send: true` o trimite imediat.
 */
export const POST = route(async (req: Request) => {
  const ctx = await requireAuth(req);
  const contentType = req.headers.get("content-type") || "";
  let body: Record<string, unknown>;
  let documents: Array<{ fileName: string; buffer: Buffer }>;
  if (contentType.includes("multipart/form-data")) {
    const form = await req.formData();
    documents = await filesFromForm(form);
    const data = parseJsonField(form.get("data"), "data");
    if (data && typeof data === "object") body = data as Record<string, unknown>;
    else {
      body = {};
      for (const k of ["title", "message", "signingOrder", "signatureLevel", "redirectUrl"]) {
        const v = form.get(k);
        if (typeof v === "string" && v !== "") body[k] = v;
      }
      for (const k of ["signers", "fields"]) {
        const v = parseJsonField(form.get(k), k);
        if (v !== undefined) body[k] = v;
      }
      const tags = form.get("tags");
      if (typeof tags === "string" && tags) {
        body.tags = tags.trim().startsWith("[") ? parseJsonField(tags, "tags") : tags.split(",").map((t) => t.trim()).filter(Boolean);
      }
      for (const k of ["reminderDays", "expiresInDays"]) {
        const v = form.get(k);
        if (typeof v === "string" && v !== "") body[k] = Number(v);
      }
      const send = form.get("send");
      if (typeof send === "string") body.send = send === "true" || send === "1";
    }
  } else {
    body = await readJson(req);
    documents = documentsFromJson(body);
  }
  const { documents: _ignored, fileBase64: _f, fileName: _n, ...rest } = body;
  void _ignored;
  void _f;
  void _n;
  const input = { ...rest, signers: Array.isArray(rest.signers) ? rest.signers : [], documents } as EnvelopeInput;
  const created = await createEnvelope(ctx, input, await metaOf(req));
  return Response.json(getEnvelopeDetail(ctx, created.envelopeId), { status: 201 });
});
