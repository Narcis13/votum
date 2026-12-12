import { apiHandler, requireSessionAuth } from "@/lib/auth";
import { resendInvitation } from "@/lib/orgs";

/** Retrimite invitația: token nou, încă 7 zile. */
export const POST = apiHandler(async (req, { params }: { params: Promise<{ id: string }> }) => {
  const ctx = await requireSessionAuth(req);
  const { id } = await params;
  const { invitation } = await resendInvitation(ctx, id);
  return Response.json({ ok: true, invitation });
});
