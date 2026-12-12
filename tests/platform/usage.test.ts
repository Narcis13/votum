import { describe, expect, it } from "vitest";
import { setupDataDir, makeUser } from "./helpers";

setupDataDir("usage");
const usage = await import("@/lib/usage");
const { getSqlite } = await import("@/lib/db");
const { getPlan } = await import("@/lib/plans");

let n = 0;
function env(orgId: string, userId: string, o: { status?: string; testMode?: boolean; source?: string; createdAt: Date; sentAt?: Date | null }) {
  n++;
  getSqlite()
    .prepare(
      `INSERT INTO envelopes (id, org_id, user_id, title, status, source, test_mode, created_at, sent_at)
       VALUES (?, ?, ?, 'T', ?, ?, ?, ?, ?)`,
    )
    .run(`env_u${n}`, orgId, userId, o.status ?? "sent", o.source ?? "app", o.testMode ? 1 : 0, o.createdAt.getTime(), o.sentAt === undefined ? o.createdAt.getTime() : o.sentAt?.getTime() ?? null);
}

describe("consum lunar", () => {
  it("numără plicurile trimise în luna curentă; exclude test_mode, ciorne și luna trecută", async () => {
    const { ctx, orgId, userId } = await makeUser();
    const other = await makeUser();
    const now = new Date(Date.UTC(2026, 11, 15, 12));
    const thisMonth = new Date(Date.UTC(2026, 11, 2));
    const lastMonth = new Date(Date.UTC(2026, 10, 28));
    env(orgId, userId, { createdAt: thisMonth });
    env(orgId, userId, { createdAt: thisMonth, status: "completed", source: "api" });
    env(orgId, userId, { createdAt: thisMonth, source: "api" });
    env(orgId, userId, { createdAt: thisMonth, source: "bulk" });
    env(orgId, userId, { createdAt: thisMonth, status: "draft", sentAt: null });
    env(orgId, userId, { createdAt: thisMonth, testMode: true, source: "api" });
    env(orgId, userId, { createdAt: lastMonth });
    env(orgId, userId, { createdAt: lastMonth, sentAt: thisMonth }); // creat luna trecută, trimis luna asta
    env(other.orgId, other.userId, { createdAt: thisMonth });
    env(orgId, userId, { createdAt: new Date(Date.UTC(2026, 10, 30, 23)) }); // 1 dec., 01:00 ora României

    expect(usage.monthStart(now).toISOString()).toBe("2026-11-30T22:00:00.000Z"); // 1 dec., 00:00 ora României
    const u = usage.getUsage(ctx.org, getPlan("pro"), now);
    expect(u).toMatchObject({
      envelopesThisMonth: 6,
      apiSendsThisMonth: 2,
      templates: 0,
      members: 1,
      pendingInvitations: 0,
      seats: 5,
      apiOverage: 0,
      limits: { envelopesPerMonth: null, apiSendsIncluded: 50, templates: null },
    });
    expect(usage.getUsage(ctx.org, getPlan("personal"), now).apiOverage).toBe(2);
  });

  it("locuri: trial = minim 5, altfel org.seats", async () => {
    const trial = await makeUser();
    expect(usage.seatLimit(trial.ctx.org)).toBe(5);
    const paid = await makeUser({ plan: "pro", planStatus: "active", seats: 3 });
    expect(usage.seatLimit(paid.ctx.org)).toBe(3);
  });
});
