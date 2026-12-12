import { z } from "zod";
import { apiHandler, emailSchema, parseJson, requireAdmin, requireSessionAuth } from "@/lib/auth";
import { inviteMember, listPendingInvitations } from "@/lib/orgs";

export const GET = apiHandler(async (req) => {
  const ctx = await requireSessionAuth(req);
  requireAdmin(ctx);
  return Response.json({ data: listPendingInvitations(ctx.org.id) });
});

const bodySchema = z.object({
  email: emailSchema,
  role: z.enum(["admin", "member"], "Rolul trebuie să fie admin sau member").default("member"),
});

/** Invită un membru (email cu link valabil 7 zile). */
export const POST = apiHandler(async (req) => {
  const ctx = await requireSessionAuth(req);
  const body = await parseJson(req, bodySchema);
  const { invitation } = await inviteMember(ctx, body);
  return Response.json({ ok: true, invitation }, { status: 201 });
});
