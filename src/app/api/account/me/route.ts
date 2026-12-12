import { z } from "zod";
import { ApiError, apiHandler, getUserById, normalizePhone, parseJson, requireAuth, requireSessionAuth, updateProfile } from "@/lib/auth";
import { listUserOrgs, serializeOrg } from "@/lib/orgs";
import { getUsage } from "@/lib/usage";

export const GET = apiHandler(async (req) => {
  const ctx = await requireAuth(req);
  const user = getUserById(ctx.user.id)!;
  return Response.json({
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      emailVerified: Boolean(user.emailVerifiedAt),
      totpEnabled: user.totpEnabled,
      createdAt: user.createdAt.toISOString(),
    },
    org: serializeOrg(ctx.org),
    role: ctx.role,
    orgs: listUserOrgs(ctx.user.id),
    plan: ctx.plan,
    usage: getUsage(ctx.org, ctx.plan),
    via: ctx.via,
    testMode: ctx.testMode,
  });
});

const patchSchema = z.object({
  name: z.string().trim().min(1, "Numele este obligatoriu").max(120).optional(),
  phone: z.string().trim().max(30).nullable().optional(),
});

/** Actualizează profilul (nume, telefon). Telefonul se normalizează la E.164. */
export const PATCH = apiHandler(async (req) => {
  const ctx = await requireSessionAuth(req);
  const body = await parseJson(req, patchSchema);
  let phone: string | null | undefined = undefined;
  if (body.phone !== undefined) {
    if (body.phone === null || body.phone === "") phone = null;
    else {
      phone = normalizePhone(body.phone);
      if (!phone) throw new ApiError(400, "Număr de telefon invalid. Exemplu: 0722123456 sau +40722123456");
    }
  }
  updateProfile(ctx.user.id, { name: body.name, phone });
  const user = getUserById(ctx.user.id)!;
  return Response.json({
    ok: true,
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      emailVerified: Boolean(user.emailVerifiedAt),
      totpEnabled: user.totpEnabled,
    },
  });
});
