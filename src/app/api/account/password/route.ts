import { z } from "zod";
import { apiHandler, changePassword, parseJson, passwordSchema, requireSessionAuth } from "@/lib/auth";
import { checkRateLimits, MINUTE, tooManyRequests } from "@/lib/rate-limit";

const bodySchema = z.object({
  currentPassword: z.string().min(1, "Introdu parola curentă").max(200),
  newPassword: passwordSchema,
});

/** Schimbă parola; celelalte sesiuni ale utilizatorului sunt închise. */
export const POST = apiHandler(async (req) => {
  const ctx = await requireSessionAuth(req);
  const limited = checkRateLimits([{ key: `password:${ctx.user.id}`, limit: 10, windowMs: 15 * MINUTE }]);
  if (limited) return tooManyRequests(limited);
  const body = await parseJson(req, bodySchema);
  changePassword(ctx.user.id, body.currentPassword, body.newPassword, ctx.sessionId);
  return Response.json({ ok: true });
});
