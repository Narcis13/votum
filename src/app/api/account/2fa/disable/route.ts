import { z } from "zod";
import { apiHandler, parseJson, requireSessionAuth } from "@/lib/auth";
import { disableTotp } from "@/lib/totp";
import { checkRateLimits, MINUTE, tooManyRequests } from "@/lib/rate-limit";

const bodySchema = z.object({
  password: z.string().min(1, "Introdu parola").max(200),
  code: z.string().trim().min(6, "Introdu codul").max(40),
});

/** Dezactivează 2FA: cere parola și un cod (TOTP sau de recuperare). */
export const POST = apiHandler(async (req) => {
  const ctx = await requireSessionAuth(req);
  const limited = checkRateLimits([{ key: `2fa-disable:${ctx.user.id}`, limit: 5, windowMs: 15 * MINUTE }]);
  if (limited) return tooManyRequests(limited);
  const body = await parseJson(req, bodySchema);
  disableTotp(ctx.user.id, body.password, body.code);
  return Response.json({ ok: true });
});
