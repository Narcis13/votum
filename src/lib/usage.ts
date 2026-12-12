/**
 * Consumul unei organizații în luna curentă, calculat din tabele (fără contoare
 * separate). Plicurile în mod test și ciornele nu se numără.
 */
import { getSqlite } from "./db";
import type { Organization } from "./auth";
import type { Plan } from "./plans";
import { startOfMonthBucharest } from "./pdf/format";

/**
 * Începutul lunii curente, ora României (aceeași regulă ca limitele din
 * modulul de plicuri, ca cifrele din aplicație să coincidă).
 */
export function monthStart(now = new Date()) {
  return startOfMonthBucharest(now);
}

function count(sql: string, ...args: unknown[]) {
  const row = getSqlite().prepare(sql).get(...args) as { n: number } | undefined;
  return row?.n ?? 0;
}

/** Plicuri trimise luna aceasta (exclus test_mode; ciornele nu au sent_at). */
export function envelopesThisMonth(orgId: string, now = new Date(), source?: "app" | "api" | "bulk") {
  const since = monthStart(now).getTime();
  return count(
    `SELECT COUNT(*) AS n FROM envelopes
     WHERE org_id = ? AND test_mode = 0 AND sent_at IS NOT NULL
       AND sent_at >= ?${source ? " AND source = ?" : ""}`,
    orgId,
    since,
    ...(source ? [source] : []),
  );
}

export function activeTemplates(orgId: string) {
  return count(
    `SELECT COUNT(*) AS n FROM templates WHERE org_id = ? AND archived_at IS NULL`,
    orgId,
  );
}

export function memberCount(orgId: string) {
  return count(`SELECT COUNT(*) AS n FROM memberships WHERE org_id = ?`, orgId);
}

export function pendingInvitationCount(orgId: string, now = new Date()) {
  return count(
    `SELECT COUNT(*) AS n FROM invitations
     WHERE org_id = ? AND accepted_at IS NULL AND revoked_at IS NULL AND expires_at > ?`,
    orgId,
    now.getTime(),
  );
}

/** Locuri disponibile: în trial până la 5, altfel `org.seats`. */
export function seatLimit(org: Organization) {
  return org.planStatus === "trialing" ? Math.max(5, org.seats) : org.seats;
}

export type Usage = {
  periodStart: string;
  envelopesThisMonth: number;
  apiSendsThisMonth: number;
  templates: number;
  members: number;
  pendingInvitations: number;
  seats: number;
  limits: {
    envelopesPerMonth: number | null;
    apiSendsIncluded: number;
    templates: number | null;
  };
  /** Trimiteri API peste cele incluse (facturate separat). */
  apiOverage: number;
};

export function getUsage(org: Organization, plan: Plan, now = new Date()): Usage {
  const apiSends = envelopesThisMonth(org.id, now, "api");
  return {
    periodStart: monthStart(now).toISOString(),
    envelopesThisMonth: envelopesThisMonth(org.id, now),
    apiSendsThisMonth: apiSends,
    templates: activeTemplates(org.id),
    members: memberCount(org.id),
    pendingInvitations: pendingInvitationCount(org.id, now),
    seats: seatLimit(org),
    limits: {
      envelopesPerMonth: plan.limits.envelopesPerMonth,
      apiSendsIncluded: plan.limits.apiSendsIncluded,
      templates: plan.limits.templates,
    },
    apiOverage: Math.max(0, apiSends - plan.limits.apiSendsIncluded),
  };
}
