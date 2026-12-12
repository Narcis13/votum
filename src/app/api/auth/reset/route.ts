import { z } from "zod";
import { ApiError, apiHandler, clientMeta, parseJson, passwordSchema, resetPasswordWithToken } from "@/lib/auth";
import { checkRateLimits, MINUTE, tooManyRequests } from "@/lib/rate-limit";

const bodySchema = z.object({ token: z.string().trim().min(10).max(200), password: passwordSchema });

/** Setează parola nouă și închide toate sesiunile utilizatorului. */
export const POST = apiHandler(async (req) => {
  const meta = await clientMeta(req);
  const limited = checkRateLimits([{ key: `reset:ip:${meta.ip}`, limit: 20, windowMs: 15 * MINUTE }]);
  if (limited) return tooManyRequests(limited);
  const body = await parseJson(req, bodySchema);
  const userId = resetPasswordWithToken(body.token, body.password);
  if (!userId) {
    throw new ApiError(400, "Linkul de resetare este invalid sau a expirat. Cere unul nou.", "invalid_token");
  }
  return Response.json({ ok: true });
});
