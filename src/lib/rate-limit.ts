/**
 * Limitare de rată în memorie (fereastră fixă), suficientă pentru o singură
 * instanță Node. Cheile sunt de forma `login:ip:1.2.3.4`, `login:email:x@y.ro`.
 * Starea trăiește pe globalThis ca să supraviețuiască reîncărcărilor în dev.
 */

type Bucket = { count: number; resetAt: number };

const store = (() => {
  const g = globalThis as unknown as { __deacordRateLimit?: Map<string, Bucket> };
  if (!g.__deacordRateLimit) g.__deacordRateLimit = new Map();
  return g.__deacordRateLimit;
})();

let lastSweep = 0;
function sweep(now: number) {
  if (now - lastSweep < 60_000) return;
  lastSweep = now;
  for (const [k, b] of store) if (b.resetAt <= now) store.delete(k);
}

export type RateLimitResult = { ok: boolean; remaining: number; retryAfterSec: number };

/** Consumă o încercare din bucket-ul `key`. */
export function rateLimit(key: string, limit: number, windowMs: number, now = Date.now()): RateLimitResult {
  sweep(now);
  let b = store.get(key);
  if (!b || b.resetAt <= now) {
    b = { count: 0, resetAt: now + windowMs };
    store.set(key, b);
  }
  b.count += 1;
  const ok = b.count <= limit;
  return {
    ok,
    remaining: Math.max(0, limit - b.count),
    retryAfterSec: ok ? 0 : Math.max(1, Math.ceil((b.resetAt - now) / 1000)),
  };
}

/** Verifică mai multe reguli deodată; întoarce prima depășită (sau null). */
export function checkRateLimits(
  rules: Array<{ key: string; limit: number; windowMs: number }>,
  now = Date.now(),
): RateLimitResult | null {
  let worst: RateLimitResult | null = null;
  for (const r of rules) {
    const res = rateLimit(r.key, r.limit, r.windowMs, now);
    if (!res.ok && (!worst || res.retryAfterSec > worst.retryAfterSec)) worst = res;
  }
  return worst;
}

/** Resetează un bucket (ex. după autentificare reușită). */
export function resetRateLimit(key: string) {
  store.delete(key);
}

/** Doar pentru teste. */
export function clearRateLimits() {
  store.clear();
}

export function rateLimitMessage(retryAfterSec: number) {
  const min = Math.ceil(retryAfterSec / 60);
  return min <= 1
    ? "Prea multe încercări. Încearcă din nou peste un minut."
    : `Prea multe încercări. Încearcă din nou peste ${min} minute.`;
}

export function tooManyRequests(res: RateLimitResult) {
  return Response.json(
    { error: rateLimitMessage(res.retryAfterSec), code: "rate_limited" },
    { status: 429, headers: { "Retry-After": String(res.retryAfterSec) } },
  );
}

export const MINUTE = 60_000;
