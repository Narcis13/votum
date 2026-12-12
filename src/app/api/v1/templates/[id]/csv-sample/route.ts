import { apiHandler, requireAuth } from "@/lib/auth";
import { csvSample } from "@/lib/bulk";
import { getTemplate } from "@/lib/templates";

/** CSV exemplu pentru trimiterea în masă cu acest șablon (`;`, UTF-8 cu BOM — se deschide corect în Excel). */
export const GET = apiHandler(async (req, { params }: { params: Promise<{ id: string }> }) => {
  const ctx = await requireAuth(req);
  const { id } = await params;
  const tpl = getTemplate(ctx, id);
  const safeName = tpl.name.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-|-$/g, "").toLowerCase() || "sablon";
  return new Response(csvSample(tpl.roles), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${safeName}-exemplu.csv"`,
      "Cache-Control": "no-store",
    },
  });
});
