import { z } from "zod";
import { apiHandler, parseJson, requireSessionAuth } from "@/lib/auth";
import { changeMemberRole, removeMember } from "@/lib/orgs";

const patchSchema = z.object({ role: z.enum(["admin", "member"], "Rolul trebuie să fie admin sau member") });

export const PATCH = apiHandler(async (req, { params }: { params: Promise<{ userId: string }> }) => {
  const ctx = await requireSessionAuth(req);
  const { userId } = await params;
  const body = await parseJson(req, patchSchema);
  changeMemberRole(ctx, userId, body.role);
  return Response.json({ ok: true });
});

export const DELETE = apiHandler(async (req, { params }: { params: Promise<{ userId: string }> }) => {
  const ctx = await requireSessionAuth(req);
  const { userId } = await params;
  removeMember(ctx, userId);
  return Response.json({ ok: true });
});
