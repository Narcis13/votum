import { z } from "zod";
import {
  ApiError,
  apiHandler,
  clientMeta,
  completeTwoFactorSession,
  destroySession,
  getSessionRow,
  parseJson,
} from "@/lib/auth";
import { remainingRecoveryCodes, verifySecondFactor } from "@/lib/totp";
import { checkRateLimits, MINUTE, resetRateLimit, tooManyRequests } from "@/lib/rate-limit";

const PENDING_TTL_MS = 10 * MINUTE;
const bodySchema = z.object({ code: z.string().trim().min(6, "Introdu codul").max(40) });

/** Al doilea pas al autentificării: cod TOTP (6 cifre) sau cod de recuperare. */
export const POST = apiHandler(async (req) => {
  const session = await getSessionRow();
  if (!session || !session.twoFactorPending) {
    throw new ApiError(400, "Nu există o autentificare în așteptare. Autentifică-te din nou.", "no_pending_login");
  }
  if (Date.now() - session.createdAt.getTime() > PENDING_TTL_MS) {
    await destroySession();
    throw new ApiError(400, "Au trecut mai mult de 10 minute. Autentifică-te din nou.", "pending_expired");
  }
  const meta = await clientMeta(req);
  const limited = checkRateLimits([
    { key: `2fa:user:${session.userId}`, limit: 5, windowMs: 15 * MINUTE },
    { key: `2fa:ip:${meta.ip}`, limit: 20, windowMs: 15 * MINUTE },
  ]);
  if (limited) {
    await destroySession();
    return tooManyRequests(limited);
  }
  const body = await parseJson(req, bodySchema);
  const method = verifySecondFactor(session.userId, body.code);
  if (!method) throw new ApiError(401, "Cod incorect", "invalid_code");
  resetRateLimit(`2fa:user:${session.userId}`);
  completeTwoFactorSession(session.id);
  return Response.json({
    ok: true,
    method,
    ...(method === "recovery" ? { remainingRecoveryCodes: remainingRecoveryCodes(session.userId) } : {}),
  });
});
