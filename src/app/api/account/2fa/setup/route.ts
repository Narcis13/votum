import { apiHandler, requireSessionAuth } from "@/lib/auth";
import { beginTotpSetup } from "@/lib/totp";

/** Generează un secret TOTP nou (inactiv până la /enable). UI-ul desenează QR-ul din otpauthUri. */
export const POST = apiHandler(async (req) => {
  const ctx = await requireSessionAuth(req);
  const { secret, otpauthUri } = beginTotpSetup(ctx.user.id);
  return Response.json({ secret, otpauthUri });
});
