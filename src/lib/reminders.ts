/**
 * Reamintiri automate și expirarea plicurilor (rulate de lib/cron).
 *
 * Reamintire: plic „sent”, reminderDays > 0, au trecut reminderDays zile de la
 * ultima reamintire (sau de la trimitere) → mesaj către semnatarii „la rând”
 * care n-au semnat (nu și cei cu canal „link”).
 */
import { and, eq, isNotNull, isNull, lte } from "drizzle-orm";
import { getDb, schema } from "./db";
import { expireEnvelope } from "./envelopes/expiry";
import { remindSigners } from "./envelopes/recipients";

const DAY = 86_400_000;

export async function sendAutomaticReminders(now = new Date()) {
  const db = getDb();
  const candidates = db
    .select()
    .from(schema.envelopes)
    .where(eq(schema.envelopes.status, "sent"))
    .all()
    .filter((e) => e.reminderDays > 0);
  let reminded = 0;
  for (const env of candidates) {
    const last = env.lastReminderAt ?? env.sentAt;
    if (!last || now.getTime() - last.getTime() < env.reminderDays * DAY) continue;
    if (env.expiresAt && env.expiresAt.getTime() <= now.getTime()) continue;
    // Revendicăm atomic plicul ca două tick-uri simultane să nu trimită de două ori.
    const claim = db
      .update(schema.envelopes)
      .set({ lastReminderAt: now })
      .where(
        and(
          eq(schema.envelopes.id, env.id),
          env.lastReminderAt ? eq(schema.envelopes.lastReminderAt, env.lastReminderAt) : isNull(schema.envelopes.lastReminderAt),
        ),
      )
      .run();
    if (!claim.changes) continue;
    try {
      const res = await remindSigners({ ...env, lastReminderAt: now }, { automatic: true, now });
      reminded += res.filter((r) => r.status !== "skipped" && r.status !== "failed").length;
    } catch (e) {
      console.error(`[reminders] plicul ${env.id}`, e);
    }
  }
  return reminded;
}

export function expireOverdueEnvelopes(now = new Date()) {
  const due = getDb()
    .select({ id: schema.envelopes.id })
    .from(schema.envelopes)
    .where(
      and(eq(schema.envelopes.status, "sent"), isNotNull(schema.envelopes.expiresAt), lte(schema.envelopes.expiresAt, now)),
    )
    .all();
  let expired = 0;
  for (const d of due) if (expireEnvelope(d.id, now)) expired++;
  return expired;
}
