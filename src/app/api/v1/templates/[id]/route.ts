import { apiHandler, parseJson, requireAuth } from "@/lib/auth";
import { deleteTemplate, getTemplate, templatePatchSchema, updateTemplate } from "@/lib/templates";

type Params = { params: Promise<{ id: string }> };

export const GET = apiHandler(async (req, { params }: Params) => {
  const ctx = await requireAuth(req);
  const { id } = await params;
  return Response.json(getTemplate(ctx, id));
});

/**
 * Actualizează metadatele: name, description, message, signingOrder, signatureLevel,
 * roles (înlocuire; câmpurile rolurilor eliminate se șterg), tags, archived (true/false).
 */
export const PATCH = apiHandler(async (req, { params }: Params) => {
  const ctx = await requireAuth(req);
  const { id } = await params;
  const body = await parseJson(req, templatePatchSchema);
  return Response.json(updateTemplate(ctx, id, body));
});

/** Șterge definitiv (sau arhivează, dacă a fost folosit într-o trimitere în masă). */
export const DELETE = apiHandler(async (req, { params }: Params) => {
  const ctx = await requireAuth(req);
  const { id } = await params;
  return Response.json({ ok: true, ...deleteTemplate(ctx, id) });
});
