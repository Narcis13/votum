import { z } from "zod";
import { apiHandler, parseJson, requireAuth, requireSessionAuth } from "@/lib/auth";
import { serializeOrg, updateOrgSettings } from "@/lib/orgs";

export const GET = apiHandler(async (req) => {
  const ctx = await requireAuth(req);
  return Response.json({ org: serializeOrg(ctx.org), role: ctx.role });
});

const patchSchema = z.object({
  name: z.string().trim().min(1, "Numele organizației este obligatoriu").max(200).optional(),
  cui: z
    .string()
    .trim()
    .max(20)
    .regex(/^(RO)?\s?\d{2,10}$/i, "CUI invalid (ex. RO12345678 sau 12345678)")
    .nullable()
    .optional()
    .or(z.literal("")),
  address: z.string().trim().max(500).nullable().optional(),
  defaultReminderDays: z.number().int().min(0, "Minim 0 (oprit)").max(30, "Maxim 30 de zile").optional(),
});

/** Setări organizație — doar proprietar / administrator. */
export const PATCH = apiHandler(async (req) => {
  const ctx = await requireSessionAuth(req);
  const body = await parseJson(req, patchSchema);
  const org = updateOrgSettings(ctx, {
    ...body,
    cui: body.cui === "" ? null : body.cui?.replace(/\s/g, "").toUpperCase(),
  });
  return Response.json({ ok: true, org: serializeOrg(org) });
});
