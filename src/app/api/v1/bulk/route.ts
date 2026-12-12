import { apiHandler, requireAuth } from "@/lib/auth";
import { listBatches, readBulkRequest, startBulk, type BulkRowInput } from "@/lib/bulk";

/** Lista trimiterilor în masă ale organizației. */
export const GET = apiHandler(async (req) => {
  const ctx = await requireAuth(req);
  const sp = new URL(req.url).searchParams;
  return Response.json({
    data: listBatches(ctx, { limit: Number(sp.get("limit")) || 50, offset: Number(sp.get("offset")) || 0 }),
  });
});

/**
 * Pornește o trimitere în masă: fiecare rând → un plic (source "bulk").
 * Răspunde imediat (202) cu lotul; progresul: GET /api/v1/bulk/{id}.
 */
export const POST = apiHandler(async (req) => {
  const ctx = await requireAuth(req);
  const input = await readBulkRequest(req);
  const { batch } = startBulk(ctx, { ...input, rows: input.rows as BulkRowInput[] | undefined });
  return Response.json(batch, { status: 202 });
});
