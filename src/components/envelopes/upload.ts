"use client";

import { ApiError } from "@/lib/client/api";

/**
 * Încărcare multipart cu progres (fetch nu raportează progresul de upload).
 * Aruncă ApiError cu mesajul serverului, ca `api()`.
 */
export function uploadWithProgress<T>(
  url: string,
  form: FormData,
  onProgress: (ratio: number) => void,
  signal?: AbortSignal,
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", url);
    xhr.withCredentials = true;
    xhr.setRequestHeader("Accept", "application/json");
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress(e.loaded / e.total);
    };
    xhr.upload.onload = () => onProgress(1);
    xhr.onerror = () => reject(new ApiError(0, "Nu am putut contacta serverul. Verifică conexiunea și încearcă din nou.", "network"));
    xhr.onabort = () => reject(new DOMException("Anulat", "AbortError"));
    xhr.onload = () => {
      let body: unknown;
      try {
        body = xhr.responseText ? JSON.parse(xhr.responseText) : undefined;
      } catch {
        body = undefined;
      }
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve(body as T);
        return;
      }
      const data = body && typeof body === "object" ? (body as Record<string, unknown>) : undefined;
      const fallback =
        xhr.status === 413
          ? "Fișierul este prea mare."
          : xhr.status === 401
            ? "Sesiunea a expirat. Autentifică-te din nou."
            : "Încărcarea nu a reușit.";
      const message = typeof data?.error === "string" && data.error ? data.error : fallback;
      reject(new ApiError(xhr.status, message, typeof data?.code === "string" ? data.code : undefined, data));
    };
    signal?.addEventListener("abort", () => xhr.abort(), { once: true });
    xhr.send(form);
  });
}
