import { z } from "zod";
import { apiHandler, clientMeta, parseJson, requestPasswordReset } from "@/lib/auth";
import { checkRateLimits, MINUTE, tooManyRequests } from "@/lib/rate-limit";

const bodySchema = z.object({ email: z.string().trim().toLowerCase().min(3).max(254) });

/** Răspunde mereu { ok: true } — nu dezvăluim dacă există contul. */
export const POST = apiHandler(async (req) => {
  const meta = await clientMeta(req);
  const body = await parseJson(req, bodySchema);
  const limited = checkRateLimits([
    { key: `forgot:ip:${meta.ip}`, limit: 10, windowMs: 60 * MINUTE },
    { key: `forgot:email:${body.email}`, limit: 3, windowMs: 60 * MINUTE },
  ]);
  if (limited) return tooManyRequests(limited);
  // fără await: durata răspunsului nu depinde de existența contului
  void requestPasswordReset(body.email).catch((e) => console.error("[forgot]", e));
  return Response.json({ ok: true });
});
