import { apiHandler, clientMeta, requireSessionAuth, setSessionOrg } from "@/lib/auth";
import { acceptInvitation, getInvitationInfo } from "@/lib/orgs";
import { checkRateLimits, MINUTE, tooManyRequests } from "@/lib/rate-limit";

type Params = { params: Promise<{ token: string }> };

/** Detalii publice despre invitație (pentru pagina /invite/<token>). */
export const GET = apiHandler(async (req, { params }: Params) => {
  const meta = await clientMeta(req);
  const limited = checkRateLimits([{ key: `invite-view:ip:${meta.ip}`, limit: 60, windowMs: 15 * MINUTE }]);
  if (limited) return tooManyRequests(limited);
  const { token } = await params;
  return Response.json(getInvitationInfo(token));
});

/** Acceptă invitația (utilizator autentificat, cu adresa invitată). Organizația devine cea activă. */
export const POST = apiHandler(async (req, { params }: Params) => {
  const ctx = await requireSessionAuth(req);
  const { token } = await params;
  const orgId = acceptInvitation(token, ctx.user.id);
  setSessionOrg(ctx.sessionId!, ctx.user.id, orgId);
  return Response.json({ ok: true, orgId });
});
