import { z } from "zod";
import { ApiError, apiHandler, clientMeta, parseJson, verifyEmailToken } from "@/lib/auth";
import { checkRateLimits, MINUTE, tooManyRequests } from "@/lib/rate-limit";

const bodySchema = z.object({ token: z.string().trim().min(10).max(200) });

export const POST = apiHandler(async (req) => {
  const meta = await clientMeta(req);
  const limited = checkRateLimits([{ key: `verify:ip:${meta.ip}`, limit: 30, windowMs: 15 * MINUTE }]);
  if (limited) return tooManyRequests(limited);
  const body = await parseJson(req, bodySchema);
  if (!verifyEmailToken(body.token)) {
    throw new ApiError(400, "Linkul de confirmare este invalid sau a expirat.", "invalid_token");
  }
  return Response.json({ ok: true });
});
