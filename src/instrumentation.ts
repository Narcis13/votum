/**
 * Rulat o dată la pornirea fiecărei instanțe de server Next.
 * Pornește cron-ul intern (reamintiri, expirare, sigilări restante, webhook-uri)
 * doar în runtime-ul Node.js; DEACORD_DISABLE_CRON=1 îl dezactivează (ex. când
 * folosești un planificator extern cu POST /api/cron/tick).
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (process.env.DEACORD_DISABLE_CRON === "1") return;
  if (process.env.NEXT_PHASE === "phase-production-build") return;
  const { startCron } = await import("./lib/cron");
  startCron();
}
