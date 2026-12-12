import { apiHandler, requireAuth } from "@/lib/auth";
import { listDeliveries } from "@/lib/webhooks";

export const GET = apiHandler(async (req, { params }: { params: Promise<{ id: string }> }) => {
  const ctx = await requireAuth(req);
  const { id } = await params;
  const sp = new URL(req.url).searchParams;
  const status = sp.get("status");
  return Response.json({
    data: listDeliveries(ctx, id, {
      limit: Number(sp.get("limit")) || 50,
      status: status === "pending" || status === "delivered" || status === "failed" ? status : undefined,
    }),
  });
});
