import { z } from "zod";
import { apiHandler, parseJson, requireSessionAuth } from "@/lib/auth";
import { enableTotp } from "@/lib/totp";
import { checkRateLimits, MINUTE, tooManyRequests } from "@/lib/rate-limit";

const bodySchema = z.object({ code: z.string().trim().min(6, "Introdu codul de 6 cifre").max(10) });

/** Activează 2FA. Întoarce 10 coduri de recuperare — afișate o singură dată. */
export const POST = apiHandler(async (req) => {
  const ctx = await requireSessionAuth(req);
  const limited = checkRateLimits([{ key: `2fa-enable:${ctx.user.id}`, limit: 10, windowMs: 15 * MINUTE }]);
  if (limited) return tooManyRequests(limited);
  const body = await parseJson(req, bodySchema);
  const { recoveryCodes } = enableTotp(ctx.user.id, body.code);
  return Response.json({ ok: true, recoveryCodes });
});
