import { apiHandler, requireAuth } from "@/lib/auth";
import { sendTestDelivery } from "@/lib/webhooks";

/** Trimite acum un eveniment `ping` și întoarce rezultatul livrării. */
export const POST = apiHandler(async (req, { params }: { params: Promise<{ id: string }> }) => {
  const ctx = await requireAuth(req);
  const { id } = await params;
  return Response.json(await sendTestDelivery(ctx, id));
});
