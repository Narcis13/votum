import { z } from "zod";
import { apiHandler, parseJson, requireAuth } from "@/lib/auth";
import { deleteWebhook, getWebhook, updateWebhook } from "@/lib/webhooks";

type Params = { params: Promise<{ id: string }> };

export const GET = apiHandler(async (req, { params }: Params) => {
  const ctx = await requireAuth(req);
  const { id } = await params;
  return Response.json(getWebhook(ctx, id));
});

const patchSchema = z.object({
  url: z.string().trim().min(1).max(2000).optional(),
  events: z.array(z.string()).optional(),
  active: z.boolean().optional(),
});

export const PATCH = apiHandler(async (req, { params }: Params) => {
  const ctx = await requireAuth(req);
  const { id } = await params;
  const body = await parseJson(req, patchSchema);
  return Response.json(await updateWebhook(ctx, id, body));
});

export const DELETE = apiHandler(async (req, { params }: Params) => {
  const ctx = await requireAuth(req);
  const { id } = await params;
  deleteWebhook(ctx, id);
  return Response.json({ ok: true });
});
