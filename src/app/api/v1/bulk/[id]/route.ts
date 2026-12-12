import { apiHandler, requireAuth } from "@/lib/auth";
import { getBatch } from "@/lib/bulk";

/** Progresul unei trimiteri în masă + plicurile create. */
export const GET = apiHandler(async (req, { params }: { params: Promise<{ id: string }> }) => {
  const ctx = await requireAuth(req);
  const { id } = await params;
  return Response.json(getBatch(ctx, id));
});
