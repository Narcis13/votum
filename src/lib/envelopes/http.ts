/**
 * Ajutoare pentru rutele /api/v1/envelopes/** și /api/sign/** (doar în rute;
 * modulele de bibliotecă rămân independente de Next).
 */
import { secondsRo } from "../otp";
import { ApiError, clientMeta, errorResponse, requireAuth, type AuthContext } from "../auth";
import { rateLimit } from "../rate-limit";
import { DocumentError } from "../pdf/convert";
import { EnvelopeError, PlanLimitError } from "./errors";
import type { RequestMeta } from "./types";

export { requireAuth };
export type { AuthContext };

/** Transformă orice eroare în JSON `{ error, code?, ... }` cu statusul potrivit. */
export function toErrorResponse(e: unknown): Response {
  if (e instanceof PlanLimitError) {
    return Response.json(
      { error: e.message, code: "plan_limit", upgrade: true, ...(e.limit ? { limit: e.limit } : {}) },
      { status: 402 },
    );
  }
  if (e instanceof EnvelopeError || e instanceof DocumentError) {
    const extra: Record<string, unknown> = {};
    const attemptsLeft = (e as { attemptsLeft?: number }).attemptsLeft;
    if (typeof attemptsLeft === "number") extra.attemptsLeft = attemptsLeft;
    return Response.json({ error: e.message, code: e.code, ...extra }, { status: e.status });
  }
  return errorResponse(e);
}

type Handler<A extends unknown[]> = (req: Request, ...args: A) => Promise<Response>;

export function route<A extends unknown[]>(fn: Handler<A>): Handler<A> {
  return async (req, ...args) => {
    try {
      return await fn(req, ...args);
    } catch (e) {
      return toErrorResponse(e);
    }
  };
}

export async function metaOf(req: Request): Promise<RequestMeta> {
  const m = await clientMeta(req);
  return { ip: m.ip, ua: m.ua.slice(0, 500) };
}

/** Corp JSON (gol → {}). */
export async function readJson(req: Request): Promise<Record<string, unknown>> {
  const text = await req.text();
  if (!text.trim()) return {};
  try {
    const v = JSON.parse(text);
    if (v && typeof v === "object" && !Array.isArray(v)) return v as Record<string, unknown>;
    throw new Error();
  } catch {
    throw new ApiError(400, "Corpul cererii nu este JSON valid", "invalid_json");
  }
}

/** Limită de rată per IP (+ cheie suplimentară, ex. token). */
export function limit(req: Request, bucket: string, max: number, windowMs: number, extraKey = "") {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "local";
  const res = rateLimit(`sign:${bucket}:${ip}:${extraKey}`, max, windowMs);
  if (!res.ok) {
    throw new ApiError(429, `Prea multe cereri. Încearcă din nou peste ${secondsRo(res.retryAfterSec)}.`, "rate_limited", {
      retryAfter: res.retryAfterSec,
    });
  }
}

export function pdfResponse(buffer: Buffer, disposition: string, extraHeaders: Record<string, string> = {}) {
  return new Response(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Length": String(buffer.length),
      "Content-Disposition": disposition,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      ...extraHeaders,
    },
  });
}

export function fileResponse(buffer: Buffer, mimeType: string, disposition: string) {
  return new Response(new Uint8Array(buffer), {
    headers: {
      "Content-Type": mimeType,
      "Content-Length": String(buffer.length),
      "Content-Disposition": disposition,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

/**
 * Fișiere din multipart: acceptă câmpurile `files`, `file`, `documents`,
 * `documents[]`. Numele fișierului e păstrat doar ca nume afișat.
 */
export async function filesFromForm(form: FormData, maxFiles = 20) {
  const out: Array<{ fileName: string; buffer: Buffer }> = [];
  for (const key of ["files", "files[]", "file", "documents", "documents[]"]) {
    for (const v of form.getAll(key)) {
      if (typeof v === "object" && v && "arrayBuffer" in v) {
        const f = v as File;
        out.push({ fileName: f.name || "document", buffer: Buffer.from(await f.arrayBuffer()) });
      }
    }
  }
  if (out.length > maxFiles) throw new ApiError(400, `Cel mult ${maxFiles} fișiere într-o cerere`, "too_many_files");
  return out;
}

/** Documente base64 din JSON: `documents: [{ fileName, contentBase64 | base64 | data }]` sau `fileBase64` + `fileName`. */
export function documentsFromJson(body: Record<string, unknown>) {
  const out: Array<{ fileName: string; buffer: Buffer }> = [];
  const list = Array.isArray(body.documents) ? body.documents : [];
  list.forEach((d, i) => {
    const doc = (d ?? {}) as Record<string, unknown>;
    const b64 = doc.contentBase64 ?? doc.base64 ?? doc.data ?? doc.fileBase64;
    if (typeof b64 !== "string" || !b64) {
      throw new ApiError(400, `documents #${i + 1}: lipsește contentBase64`, "invalid_document");
    }
    out.push({
      fileName: typeof doc.fileName === "string" ? doc.fileName : `document-${i + 1}.pdf`,
      buffer: Buffer.from(b64.replace(/^data:[^,]*,/, ""), "base64"),
    });
  });
  if (typeof body.fileBase64 === "string") {
    out.push({
      fileName: typeof body.fileName === "string" ? body.fileName : "document.pdf",
      buffer: Buffer.from(body.fileBase64.replace(/^data:[^,]*,/, ""), "base64"),
    });
  }
  return out;
}
