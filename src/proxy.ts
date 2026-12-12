import { NextResponse, type NextRequest } from "next/server";

/**
 * Proxy (fost middleware în Next ≤ 15):
 *  1. /app/** fără cookie de sesiune → /login?next=… (verificare ieftină; autentificarea
 *     reală se face în pagini și rute prin getAuthContext).
 *  2. Antete de securitate pe toate răspunsurile. /sign/** poate fi încorporat în
 *     site-urile clienților (iframe), restul doar în aceeași origine.
 *
 * Nu importă nimic din lib/ (DB etc.) — rulează pentru fiecare cerere.
 */

const SESSION_COOKIE = "deacord_session";
const isDev = process.env.NODE_ENV !== "production";

function csp(embeddable: boolean) {
  const directives = [
    "default-src 'self'",
    // Next injectează scripturi inline (fără nonce: paginile statice rămân statice).
    // 'wasm-unsafe-eval' pentru decodorii WebAssembly din pdf.js; 'unsafe-eval' doar în dev (React).
    `script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'${isDev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    `connect-src 'self'${isDev ? " ws: wss:" : ""}`,
    // pdf.js rulează un worker (fișier propriu sau blob:)
    "worker-src 'self' blob:",
    "frame-src 'self' blob:",
    "media-src 'self' blob: data:",
    "object-src 'none'",
    "base-uri 'self'",
    // Stripe Checkout e o redirecționare de top-level, nu un formular.
    "form-action 'self'",
    `frame-ancestors ${embeddable ? "*" : "'self'"}`,
    "manifest-src 'self'",
  ];
  if (!isDev) directives.push("upgrade-insecure-requests");
  return directives.join("; ");
}

function securityHeaders(res: NextResponse, pathname: string) {
  const embeddable = pathname === "/sign" || pathname.startsWith("/sign/");
  res.headers.set("Content-Security-Policy", csp(embeddable));
  if (embeddable) res.headers.delete("X-Frame-Options");
  else res.headers.set("X-Frame-Options", "SAMEORIGIN");
  res.headers.set("X-Content-Type-Options", "nosniff");
  res.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  res.headers.set(
    "Permissions-Policy",
    "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
  );
  res.headers.set("Cross-Origin-Opener-Policy", embeddable ? "unsafe-none" : "same-origin");
  if (!isDev) res.headers.set("Strict-Transport-Security", "max-age=63072000; includeSubDomains");
  return res;
}

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  if ((pathname === "/app" || pathname.startsWith("/app/")) && !request.cookies.has(SESSION_COOKIE)) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    url.searchParams.set("next", `${pathname}${search}`);
    return securityHeaders(NextResponse.redirect(url), "/login");
  }
  return securityHeaders(NextResponse.next(), pathname);
}

export const config = {
  matcher: [
    // tot, în afară de resursele statice ale Next și imagini optimizate
    "/((?!_next/static|_next/image|favicon.ico).*)",
  ],
};
