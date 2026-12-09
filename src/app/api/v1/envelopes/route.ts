import { NextResponse } from "next/server";
import { authenticateApiKey, getCurrentUser } from "@/lib/auth";
import { createEnvelope, listEnvelopes } from "@/lib/envelopes";

async function resolveUser(req: Request) {
  const apiUser = await authenticateApiKey(req.headers.get("authorization"));
  if (apiUser) return apiUser;
  return getCurrentUser();
}

export async function GET(req: Request) {
  const user = await resolveUser(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const items = await listEnvelopes(user.id);
  return NextResponse.json({
    data: items.map((e) => ({
      id: e.id,
      title: e.title,
      status: e.status,
      fileName: e.fileName,
      documentHash: e.documentHash,
      sealedHash: e.sealedHash,
      createdAt: e.createdAt.toISOString(),
      completedAt: e.completedAt?.toISOString() ?? null,
    })),
  });
}

export async function POST(req: Request) {
  const user = await resolveUser(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const contentType = req.headers.get("content-type") || "";
    let title = "";
    let fileName = "document.pdf";
    let message = "";
    let send = true;
    let signers: Array<{ name: string; email: string }> = [];
    let fields:
      | Array<{
          signerEmail: string;
          type: string;
          page: number;
          x: number;
          y: number;
          width: number;
          height: number;
        }>
      | undefined;
    let fileBuffer: Buffer;

    if (contentType.includes("multipart/form-data")) {
      const form = await req.formData();
      title = String(form.get("title") || "Document");
      message = String(form.get("message") || "");
      send = String(form.get("send") || "true") !== "false";
      const file = form.get("file");
      if (!(file instanceof File)) {
        return NextResponse.json({ error: "file required" }, { status: 400 });
      }
      fileName = file.name || fileName;
      fileBuffer = Buffer.from(await file.arrayBuffer());
      const signersRaw = String(form.get("signers") || "[]");
      signers = JSON.parse(signersRaw);
      const fieldsRaw = form.get("fields");
      if (fieldsRaw) fields = JSON.parse(String(fieldsRaw));
    } else {
      const body = await req.json();
      title = String(body.title || "Document");
      fileName = String(body.fileName || "document.pdf");
      message = String(body.message || "");
      send = body.send !== false;
      signers = body.signers || [];
      fields = body.fields;
      if (!body.fileBase64) {
        return NextResponse.json(
          { error: "fileBase64 required" },
          { status: 400 },
        );
      }
      fileBuffer = Buffer.from(String(body.fileBase64), "base64");
    }

    if (!signers.length) {
      return NextResponse.json(
        { error: "At least one signer required" },
        { status: 400 },
      );
    }

    const created = await createEnvelope({
      userId: user.id,
      title,
      fileName,
      fileBuffer,
      message,
      signers,
      fields,
      send,
    });

    return NextResponse.json(
      {
        id: created.envelopeId,
        status: send ? "sent" : "draft",
        documentHash: created.documentHash,
        signers: created.signers.map((s) => ({
          id: s.id,
          name: s.name,
          email: s.email,
          signUrl: s.signUrl,
        })),
        links: {
          self: `/api/v1/envelopes/${created.envelopeId}`,
          audit: `/api/v1/envelopes/${created.envelopeId}/audit`,
        },
      },
      { status: 201 },
    );
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Eroare" },
      { status: 400 },
    );
  }
}
