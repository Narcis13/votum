import { z } from "zod";
import { apiHandler, parseJson, requireAuth } from "@/lib/auth";
import { createWebhook, listWebhooks, WEBHOOK_EVENTS } from "@/lib/webhooks";

export const GET = apiHandler(async (req) => {
  const ctx = await requireAuth(req);
  return Response.json({
    data: listWebhooks(ctx),
    availableEvents: WEBHOOK_EVENTS,
    webhooksEnabled: ctx.plan.features.webhooks,
  });
});

const bodySchema = z.object({
  url: z.string().trim().min(1, "URL-ul este obligatoriu").max(2000),
  events: z.array(z.string()).optional(),
  active: z.boolean().optional(),
});

/** Creează un webhook. `secret` (pentru verificarea semnăturii) este întors DOAR acum. */
export const POST = apiHandler(async (req) => {
  const ctx = await requireAuth(req);
  const body = await parseJson(req, bodySchema);
  return Response.json(await createWebhook(ctx, body), { status: 201 });
});
