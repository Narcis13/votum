/**
 * Sarcini periodice: reamintiri automate, expirare, sigilări restante,
 * reîncercarea livrărilor de webhook.
 *
 * Rulează în proces (pornit din src/instrumentation.ts la fiecare 5 minute,
 * dezactivabil cu DEACORD_DISABLE_CRON=1) și/sau extern prin
 * POST /api/cron/tick cu `Authorization: Bearer $CRON_SECRET`.
 */
import { retryPendingDeliveries } from "./webhooks";
import { expireOverdueEnvelopes, sendAutomaticReminders } from "./reminders";
import { retryPendingSeals } from "./envelopes/finalize";

export const CRON_INTERVAL_MS = 5 * 60_000;

export type TickResult = {
  startedAt: string;
  durationMs: number;
  expired: number;
  reminded: number;
  sealed: number;
  webhooksRetried: number;
  errors: string[];
  skipped?: boolean;
};

const g = globalThis as unknown as {
  __deacordCron?: { timer: ReturnType<typeof setInterval> | null; running: boolean };
};
const state = (g.__deacordCron ??= { timer: null, running: false });

export async function runTick(now = new Date()): Promise<TickResult> {
  const started = Date.now();
  const result: TickResult = {
    startedAt: new Date(started).toISOString(),
    durationMs: 0,
    expired: 0,
    reminded: 0,
    sealed: 0,
    webhooksRetried: 0,
    errors: [],
  };
  if (state.running) return { ...result, skipped: true };
  state.running = true;
  try {
    const step = async (name: string, fn: () => Promise<number> | number) => {
      try {
        return await fn();
      } catch (e) {
        result.errors.push(`${name}: ${e instanceof Error ? e.message : String(e)}`);
        console.error(`[cron] ${name}`, e);
        return 0;
      }
    };
    // Întâi expirarea, ca să nu trimitem reamintiri pentru plicuri expirate.
    result.expired = await step("expire", () => expireOverdueEnvelopes(now));
    result.reminded = await step("reminders", () => sendAutomaticReminders(now));
    result.sealed = await step("seal", () => retryPendingSeals());
    result.webhooksRetried = await step("webhooks", () => retryPendingDeliveries());
  } finally {
    state.running = false;
    result.durationMs = Date.now() - started;
  }
  return result;
}

/** Pornește intervalul o singură dată per proces (rezistent la hot reload în dev). */
export function startCron(intervalMs = CRON_INTERVAL_MS) {
  if (process.env.DEACORD_DISABLE_CRON === "1") return false;
  if (state.timer) return false;
  state.timer = setInterval(() => {
    void runTick().catch((e) => console.error("[cron] tick", e));
  }, intervalMs);
  state.timer.unref?.();
  return true;
}

export function stopCron() {
  if (state.timer) clearInterval(state.timer);
  state.timer = null;
}
