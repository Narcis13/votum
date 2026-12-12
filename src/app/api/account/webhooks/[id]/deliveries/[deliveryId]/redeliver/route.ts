import { apiHandler, requireAuth } from "@/lib/auth";
import { redeliver } from "@/lib/webhooks";

export const POST = apiHandler(
  async (req, { params }: { params: Promise<{ id: string; deliveryId: string }> }) => {
    const ctx = await requireAuth(req);
    const { id, deliveryId } = await params;
    return Response.json(await redeliver(ctx, id, deliveryId));
  },
);
