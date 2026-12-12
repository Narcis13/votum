import { apiHandler, requireAuth } from "@/lib/auth";
import { previewBulk, readBulkRequest, type BulkRowInput } from "@/lib/bulk";

/** Validează rândurile fără să trimită nimic: rânduri parsate + erori per rând. */
export const POST = apiHandler(async (req) => {
  const ctx = await requireAuth(req);
  const input = await readBulkRequest(req);
  return Response.json(
    previewBulk(ctx, input.templateId, { csv: input.csv, rows: input.rows as BulkRowInput[] | undefined }),
  );
});
