import { z } from "zod";
import {
  ApiError,
  apiHandler,
  clientMeta,
  createSession,
  createUserOnly,
  createUserWithOrg,
  emailSchema,
  ensureUserHasOrg,
  getUserByEmail,
  parseJson,
  passwordSchema,
  sendVerificationEmail,
} from "@/lib/auth";
import { acceptInvitation, assertSeatAvailable, getOrg, peekInvitation } from "@/lib/orgs";
import { checkRateLimits, MINUTE, tooManyRequests } from "@/lib/rate-limit";

const bodySchema = z.object({
  name: z.string().trim().min(1, "Numele este obligatoriu").max(120, "Numele este prea lung"),
  email: emailSchema,
  password: passwordSchema,
  orgName: z.string().trim().max(200, "Numele organizației este prea lung").optional(),
  inviteToken: z.string().trim().min(1).max(200).optional(),
});

/**
 * Înregistrare. Cu `inviteToken` valid (și același email ca invitația) contul
 * intră DOAR în organizația care a invitat (fără spațiu personal) și emailul
 * e considerat confirmat. Altfel se creează o organizație nouă (trial Pro).
 */
export const POST = apiHandler(async (req) => {
  const meta = await clientMeta(req);
  const limited = checkRateLimits([{ key: `signup:ip:${meta.ip}`, limit: 10, windowMs: 60 * MINUTE }]);
  if (limited) return tooManyRequests(limited);
  const body = await parseJson(req, bodySchema);

  if (getUserByEmail(body.email)) {
    throw new ApiError(400, "Există deja un cont cu acest email. Autentifică-te sau resetează parola.", "email_taken");
  }

  if (body.inviteToken) {
    const inv = peekInvitation(body.inviteToken);
    if (inv.email.toLowerCase() !== body.email) {
      throw new ApiError(
        400,
        `Invitația a fost trimisă către ${inv.email}. Creează contul cu această adresă.`,
        "email_mismatch",
      );
    }
    assertSeatAvailable(getOrg(inv.orgId), { includePending: false });
    const { userId } = createUserOnly({
      email: body.email,
      name: body.name,
      password: body.password,
      emailVerified: true,
    });
    let orgId: string;
    try {
      orgId = acceptInvitation(body.inviteToken, userId);
    } catch (e) {
      orgId = ensureUserHasOrg(userId);
      await createSession(userId, { orgId });
      throw e;
    }
    await createSession(userId, { orgId });
    return Response.json({ ok: true, redirect: "/app", joinedOrgId: orgId });
  }

  const { userId, orgId } = createUserWithOrg({
    email: body.email,
    name: body.name,
    password: body.password,
    orgName: body.orgName,
  });
  await createSession(userId, { orgId });
  await sendVerificationEmail(userId);
  return Response.json({ ok: true, redirect: "/app" });
});
