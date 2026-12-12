/**
 * Apelurile paginii de semnare către /api/sign/:token/**.
 * Erorile sunt `ApiError` (status, code, data: { retryAfter?, attemptsLeft? }).
 */
import { api, ApiError } from "@/lib/client/api";
import type { SignResult, SignSession } from "./types";

const base = (token: string) => `/api/sign/${encodeURIComponent(token)}`;
const opts = { redirectOn401: false } as const;

export function fetchSession(token: string) {
  return api<SignSession>(base(token), { ...opts, headers: { "Cache-Control": "no-store" } });
}

export function markViewed(token: string) {
  return api<{ viewed: boolean }>(`${base(token)}/view`, { ...opts, method: "POST" });
}

export type OtpSent = {
  sent: boolean;
  channel: "sms" | "whatsapp" | "email";
  destination: string;
  expiresAt: string;
  resendAfter: string;
  devCode?: string;
};

export function sendOtp(token: string) {
  return api<OtpSent>(`${base(token)}/otp`, { ...opts, method: "POST" });
}

export function verifyOtp(token: string, code: string) {
  return api<{ verified: boolean; verifiedAt: string }>(`${base(token)}/otp/verify`, { ...opts, json: { code } });
}

export type SignPayload = {
  signature: { type: "drawn" | "typed" | "uploaded"; dataUrl?: string; typedName: string };
  initials?: string | null;
  fields: Record<string, string | boolean | null>;
  consent: true;
};

export function submitSignature(token: string, payload: SignPayload) {
  return api<SignResult>(`${base(token)}/sign`, { ...opts, json: payload });
}

export function decline(token: string, reason: string) {
  return api<{ declined: boolean; envelopeStatus: string }>(`${base(token)}/decline`, { ...opts, json: { reason } });
}

export type UploadedAttachment = {
  id: string;
  fieldId: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
};

/** Încărcare cu progres (XHR — fetch nu raportează progresul încărcării). */
export function uploadAttachment(
  token: string,
  fieldId: string,
  file: File,
  onProgress: (fraction: number) => void,
  signal?: AbortSignal,
): Promise<UploadedAttachment> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `${base(token)}/attachments`);
    xhr.setRequestHeader("Accept", "application/json");
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress(Math.min(1, e.loaded / e.total));
    };
    xhr.onload = () => {
      let body: Record<string, unknown> = {};
      try {
        body = JSON.parse(xhr.responseText || "{}");
      } catch {
        /* corp gol */
      }
      if (xhr.status >= 200 && xhr.status < 300) resolve(body as unknown as UploadedAttachment);
      else
        reject(
          new ApiError(
            xhr.status,
            typeof body.error === "string" ? body.error : "Încărcarea nu a reușit. Încearcă din nou.",
            typeof body.code === "string" ? body.code : undefined,
            body,
          ),
        );
    };
    xhr.onerror = () =>
      reject(new ApiError(0, "Nu am putut trimite fișierul. Verifică conexiunea și încearcă din nou.", "network"));
    xhr.onabort = () => reject(new DOMException("Anulat", "AbortError"));
    signal?.addEventListener("abort", () => xhr.abort());
    const form = new FormData();
    form.append("file", file, file.name);
    form.append("fieldId", fieldId);
    xhr.send(form);
  });
}

/** Secunde de așteptat după un 429 (din `retryAfter`), altfel null. */
export function retryAfterOf(e: unknown): number | null {
  if (e instanceof ApiError && e.status === 429) {
    const v = Number(e.data?.retryAfter);
    return Number.isFinite(v) && v > 0 ? Math.ceil(v) : 30;
  }
  return null;
}

export { ApiError };
