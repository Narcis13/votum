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
    id: data.envelope.id,
    title: data.envelope.title,
    status: data.envelope.status,
    fileName: data.envelope.fileName,
    documentHash: data.envelope.documentHash,
    sealedHash: data.envelope.sealedHash,
    message: data.envelope.message,
    createdAt: data.envelope.createdAt.toISOString(),
    completedAt: data.envelope.completedAt?.toISOString() ?? null,
    signers: data.signers.map((s) => ({
      id: s.id,
      name: s.name,
      email: s.email,
      status: s.status,
      signUrl: s.signUrl,
      signedAt: s.signedAt?.toISOString() ?? null,
    })),
    fields: data.fields.map((f) => ({
      id: f.id,
      signerId: f.signerId,
      type: f.type,
      page: f.page,
      x: f.x,
      y: f.y,
      width: f.width,
      height: f.height,
      value: f.value,
    })),
    downloadUrl:
      data.envelope.status === "completed"
        ? `/api/v1/envelopes/${id}/download`
        : null,
  });
}
