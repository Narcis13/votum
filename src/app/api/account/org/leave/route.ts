import { apiHandler, requireSessionAuth, setSessionOrg } from "@/lib/auth";
import { leaveOrg } from "@/lib/orgs";

/** Părăsește organizația activă. Proprietarul trebuie să transfere întâi calitatea. */
export const POST = apiHandler(async (req) => {
  const ctx = await requireSessionAuth(req);
  const nextOrgId = leaveOrg(ctx);
  setSessionOrg(ctx.sessionId!, ctx.user.id, nextOrgId);
  return Response.json({ ok: true, orgId: nextOrgId });
});
