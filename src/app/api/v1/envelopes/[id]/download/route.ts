import fs from "fs";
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
  if (!data?.envelope.sealedPath) {
    return NextResponse.json(
      { error: "Document not sealed yet" },
      { status: 404 },
    );
  }
  const bytes = fs.readFileSync(data.envelope.sealedPath);
  return new NextResponse(bytes, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="votum-${id}.pdf"`,
    },
  });
}
