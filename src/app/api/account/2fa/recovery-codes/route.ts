import { z } from "zod";
import { apiHandler, parseJson, requireSessionAuth } from "@/lib/auth";
import { regenerateRecoveryCodes, remainingRecoveryCodes } from "@/lib/totp";
import { checkRateLimits, MINUTE, tooManyRequests } from "@/lib/rate-limit";

/** Câte coduri de recuperare au mai rămas. */
export const GET = apiHandler(async (req) => {
  const ctx = await requireSessionAuth(req);
  return Response.json({ remaining: remainingRecoveryCodes(ctx.user.id) });
});

const bodySchema = z.object({
  password: z.string().min(1, "Introdu parola").max(200),
  code: z.string().trim().min(6, "Introdu codul").max(40),
});

/** Generează 10 coduri noi (cele vechi devin invalide). */
export const POST = apiHandler(async (req) => {
  const ctx = await requireSessionAuth(req);
  const limited = checkRateLimits([{ key: `2fa-codes:${ctx.user.id}`, limit: 5, windowMs: 15 * MINUTE }]);
  if (limited) return tooManyRequests(limited);
  const body = await parseJson(req, bodySchema);
  return Response.json({ ok: true, ...regenerateRecoveryCodes(ctx.user.id, body.password, body.code) });
});
