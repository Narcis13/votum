import { NextResponse } from "next/server";
import { authenticateApiKey, getCurrentUser } from "@/lib/auth";
import { getEnvelopeForUser } from "@/lib/envelopes";

async function resolveUser(req: Request) {
  const apiUser = await authenticateApiKey(req.headers.get("authorization"));
  if (apiUser) return apiUser;
  return getCurrentUser();
}

export async function GET(
  req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const user = await resolveUser(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await ctx.params;
  const data = await getEnvelopeForUser(user.id, id);
  if (!data) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  return NextResponse.json({
    envelopeId: id,
    events: data.audit
      .slice()
      .reverse()
      .map((a) => ({
        id: a.id,
        event: a.event,
        detail: a.detail,
        signerId: a.signerId,
        ipAddress: a.ipAddress,
        hash: a.hash,
        prevHash: a.prevHash,
        createdAt: a.createdAt.toISOString(),
      })),
  });
}
