import { apiHandler, requireSessionAuth } from "@/lib/auth";
import { listMembers, listPendingInvitations } from "@/lib/orgs";
import { seatLimit } from "@/lib/usage";

export const GET = apiHandler(async (req) => {
  const ctx = await requireSessionAuth(req);
  const members = listMembers(ctx.org.id);
  const invitations = listPendingInvitations(ctx.org.id).filter((i) => !i.expired);
  return Response.json({
    data: members,
    seats: { limit: seatLimit(ctx.org), used: members.length + invitations.length, members: members.length, pendingInvitations: invitations.length },
    teamsEnabled: ctx.plan.features.teams,
  });
});
