import { z } from "zod";
import {
  apiHandler,
  clientMeta,
  createSession,
  deleteSessionById,
  ensureUserHasOrg,
  getSessionRow,
  parseJson,
  verifyPassword,
} from "@/lib/auth";
import { checkRateLimits, MINUTE, resetRateLimit, tooManyRequests } from "@/lib/rate-limit";

const bodySchema = z.object({
  email: z.string().trim().toLowerCase().min(1, "Emailul este obligatoriu").max(254),
  password: z.string().min(1, "Parola este obligatorie").max(200),
});

export const POST = apiHandler(async (req) => {
  const meta = await clientMeta(req);
  const body = await parseJson(req, bodySchema);
  const emailKey = `login:email:${body.email}`;
  const limited = checkRateLimits([
    { key: `login:ip:${meta.ip}`, limit: 30, windowMs: 15 * MINUTE },
    { key: emailKey, limit: 10, windowMs: 15 * MINUTE },
  ]);
  if (limited) return tooManyRequests(limited);

  let user;
  try {
    user = verifyPassword(body.email, body.password);
  } catch {
    return Response.json({ error: "Email sau parolă incorectă", code: "invalid_credentials" }, { status: 401 });
  }
  resetRateLimit(emailKey);

  // nu refolosim o sesiune veche din același browser
  const previous = await getSessionRow();
  if (previous) deleteSessionById(previous.id);

  const orgId = ensureUserHasOrg(user.id);
  if (user.totpEnabled) {
    await createSession(user.id, { orgId, twoFactorPending: true });
    return Response.json({ ok: true, twoFactorRequired: true });
  }
  await createSession(user.id, { orgId });
  return Response.json({ ok: true, twoFactorRequired: false });
});
