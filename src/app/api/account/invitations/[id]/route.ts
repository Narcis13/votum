import { apiHandler, requireSessionAuth } from "@/lib/auth";
import { revokeInvitation } from "@/lib/orgs";

export const DELETE = apiHandler(async (req, { params }: { params: Promise<{ id: string }> }) => {
  const ctx = await requireSessionAuth(req);
  const { id } = await params;
  revokeInvitation(ctx, id);
  return Response.json({ ok: true });
});
