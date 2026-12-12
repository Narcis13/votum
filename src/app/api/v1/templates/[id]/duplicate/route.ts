import { apiHandler, requireAuth } from "@/lib/auth";
import { duplicateTemplate } from "@/lib/templates";

export const POST = apiHandler(async (req, { params }: { params: Promise<{ id: string }> }) => {
  const ctx = await requireAuth(req);
  const { id } = await params;
  return Response.json(duplicateTemplate(ctx, id), { status: 201 });
});
