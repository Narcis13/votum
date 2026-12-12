import { apiHandler, getUserById, requireSessionAuth, sendVerificationEmail } from "@/lib/auth";
import { checkRateLimits, MINUTE, tooManyRequests } from "@/lib/rate-limit";

export const POST = apiHandler(async (req) => {
  const ctx = await requireSessionAuth(req);
  if (getUserById(ctx.user.id)?.emailVerifiedAt) {
    return Response.json({ ok: true, alreadyVerified: true });
  }
  const limited = checkRateLimits([{ key: `resend-verify:${ctx.user.id}`, limit: 3, windowMs: 60 * MINUTE }]);
  if (limited) return tooManyRequests(limited);
  await sendVerificationEmail(ctx.user.id);
  return Response.json({ ok: true });
});
