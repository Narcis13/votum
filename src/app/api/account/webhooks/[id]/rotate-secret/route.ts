import { apiHandler, requireAuth } from "@/lib/auth";
import { rotateWebhookSecret } from "@/lib/webhooks";

/** Secret nou (cel vechi nu mai e acceptat). Întors o singură dată. */
export const POST = apiHandler(async (req, { params }: { params: Promise<{ id: string }> }) => {
  const ctx = await requireAuth(req);
  const { id } = await params;
  return Response.json(rotateWebhookSecret(ctx, id));
});
