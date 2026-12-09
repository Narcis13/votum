import fs from "fs";
import { NextResponse } from "next/server";
import { applySignature, getSigningSession, markViewed } from "@/lib/envelopes";

function clientMeta(req: Request) {
  return {
    ip:
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      req.headers.get("x-real-ip") ||
      "127.0.0.1",
    ua: req.headers.get("user-agent") || "",
  };
}

export async function GET(
  req: Request,
  ctx: { params: Promise<{ token: string }> },
) {
  const { token } = await ctx.params;
  const meta = clientMeta(req);
  const session = await markViewed(token, meta);
  if (!session) {
    return NextResponse.json({ error: "Invalid token" }, { status: 404 });
  }

  const pdfBytes = fs.readFileSync(session.envelope.filePath);
  return NextResponse.json({
    signer: {
      name: session.signer.name,
      email: session.signer.email,
      status: session.signer.status,
    },
    envelope: {
      id: session.envelope.id,
      title: session.envelope.title,
      status: session.envelope.status,
      message: session.envelope.message,
      fileName: session.envelope.fileName,
    },
    fields: session.fields,
    documentBase64: pdfBytes.toString("base64"),
  });
}

export async function POST(
  req: Request,
  ctx: { params: Promise<{ token: string }> },
) {
  const { token } = await ctx.params;
  const meta = clientMeta(req);
  try {
    const body = await req.json();
    const result = await applySignature({
      token,
      typedName: String(body.typedName || ""),
      signaturePng: body.signaturePng || null,
      consent: Boolean(body.consent),
      ip: meta.ip,
      ua: meta.ua,
    });
    return NextResponse.json({ ok: true, ...result });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Eroare" },
      { status: 400 },
    );
  }
}
