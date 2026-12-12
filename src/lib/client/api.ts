/**
 * Client fetch pentru API-ul DeAcord (`/api/**`), din browser.
 * Erorile serverului au forma `{ error: string, code?: string }`.
 */

export class ApiError extends Error {
  readonly status: number;
  readonly code?: string;
  /** Corpul JSON complet al răspunsului de eroare (ex. `{ upgrade: true }` la 402). */
  readonly data?: Record<string, unknown>;

  constructor(status: number, message: string, code?: string, data?: Record<string, unknown>) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.data = data;
  }

  /** 402 cu `code: "plan_limit"` — limită de plan atinsă. */
  get isPlanLimit() {
    return this.status === 402 || this.code === "plan_limit";
  }
}

export type ApiOptions = {
  /** Implicit GET, sau POST când există `json` / `formData`. */
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  /** Corp JSON (setează Content-Type). */
  json?: unknown;
  /** Corp multipart (încărcări de fișiere). */
  formData?: FormData;
  signal?: AbortSignal;
  headers?: Record<string, string>;
  /**
   * La 401, pe paginile din /app, redirecționează la `/login?next=<pagina curentă>`.
   * Implicit true. Pune false pentru apeluri unde 401 e un răspuns așteptat.
   */
  redirectOn401?: boolean;
};

const FALLBACK: Record<number, string> = {
  0: "Nu am putut contacta serverul. Verifică conexiunea și încearcă din nou.",
  400: "Datele trimise nu sunt valide.",
  401: "Sesiunea a expirat. Autentifică-te din nou.",
  402: "Ai atins limita planului tău.",
  403: "Nu ai drepturi pentru această acțiune.",
  404: "Nu am găsit ce căutai.",
  409: "Conflict: datele s-au schimbat între timp. Reîncarcă pagina.",
  413: "Fișierul este prea mare.",
  429: "Prea multe încercări. Așteaptă puțin și încearcă din nou.",
  500: "A apărut o eroare pe server. Încearcă din nou în câteva momente.",
};

function fallbackMessage(status: number) {
  return FALLBACK[status] ?? (status >= 500 ? FALLBACK[500] : "Cererea nu a reușit.");
}

/**
 * `const env = await api<Envelope>("/api/v1/envelopes", { json: { title } })`
 * Aruncă `ApiError` pentru orice răspuns non-2xx sau eroare de rețea.
 * Răspunsurile 204 / fără corp întorc `undefined`.
 */
export async function api<T = unknown>(path: string, opts: ApiOptions = {}): Promise<T> {
  const { json, formData, signal, headers = {}, redirectOn401 = true } = opts;
  const method = opts.method ?? (json !== undefined || formData ? "POST" : "GET");
  const init: RequestInit = {
    method,
    signal,
    credentials: "same-origin",
    headers: { Accept: "application/json", ...headers },
  };
  if (json !== undefined) {
    (init.headers as Record<string, string>)["Content-Type"] = "application/json";
    init.body = JSON.stringify(json);
  } else if (formData) {
    init.body = formData;
  }

  let res: Response;
  try {
    res = await fetch(path, init);
  } catch (e) {
    if (e instanceof DOMException && e.name === "AbortError") throw e;
    throw new ApiError(0, fallbackMessage(0), "network");
  }

  const text = await res.text();
  let body: unknown = undefined;
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      body = undefined;
    }
  }

  if (!res.ok) {
    const data = body && typeof body === "object" ? (body as Record<string, unknown>) : undefined;
    const message = typeof data?.error === "string" && data.error ? data.error : fallbackMessage(res.status);
    const code = typeof data?.code === "string" ? data.code : undefined;
    if (
      res.status === 401 &&
      redirectOn401 &&
      typeof window !== "undefined" &&
      window.location.pathname.startsWith("/app")
    ) {
      const next = window.location.pathname + window.location.search;
      window.location.assign(`/login?next=${encodeURIComponent(next)}`);
    }
    throw new ApiError(res.status, message, code, data);
  }

  return body as T;
}

/** Mesajul de afișat pentru orice eroare prinsă (ApiError sau altceva). */
export function errorMessage(e: unknown, fallback = "Ceva nu a mers. Încearcă din nou."): string {
  if (e instanceof ApiError) return e.message;
  if (e instanceof Error && e.message) return e.message;
  return fallback;
}

/** Validează un `?next=` ca să rămână pe același site (fără open redirect). */
export function safeNext(next: string | null | undefined, fallback = "/app"): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return fallback;
  return next;
}
