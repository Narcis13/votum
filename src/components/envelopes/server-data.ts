import { getUserById, type AuthContext } from "@/lib/auth";
import { getSqlite } from "@/lib/db";
import { configuredChannels } from "@/lib/notify";
import { officeConversionAvailable } from "@/lib/pdf/convert";
import { PLAN_ORDER, PLANS } from "@/lib/plans";
import type { Me, PlanInfo, SystemInfo } from "./types";

/** Datele de server folosite de ecranele din /app (doar în Server Components). */

type Feature = keyof PlanInfo["unlocks"];
const FEATURES: Feature[] = ["signingOrder", "smsWhatsapp", "advancedSignature", "editAfterSend", "tags", "bulkSend"];

export function planInfo(ctx: AuthContext): PlanInfo {
  const p = ctx.plan;
  const unlocks: PlanInfo["unlocks"] = {};
  for (const f of FEATURES) {
    const first = PLAN_ORDER.map((id) => PLANS[id]).find((pl) => pl.features[f]);
    if (first) unlocks[f] = first.name;
  }
  return {
    id: p.id,
    name: p.name,
    limits: {
      envelopesPerMonth: p.limits.envelopesPerMonth,
      signersPerEnvelope: p.limits.signersPerEnvelope,
      documentsPerEnvelope: p.limits.documentsPerEnvelope,
      maxFileMb: p.limits.maxFileMb,
      templates: p.limits.templates,
    },
    features: {
      signingOrder: p.features.signingOrder,
      smsWhatsapp: p.features.smsWhatsapp,
      advancedSignature: p.features.advancedSignature,
      bulkSend: p.features.bulkSend,
      editAfterSend: p.features.editAfterSend,
      tags: p.features.tags,
    },
    unlocks,
  };
}

export function systemInfo(): SystemInfo {
  let officeConversion: boolean | null = null;
  try {
    officeConversion = Boolean(officeConversionAvailable());
  } catch {
    officeConversion = null;
  }
  return { channels: configuredChannels(), officeConversion };
}

export function meInfo(ctx: AuthContext): Me {
  const phone = getUserById(ctx.user.id)?.phone ?? null;
  return { name: ctx.user.name, email: ctx.user.email, phone };
}

/** Etichetele folosite în organizație, cele mai frecvente primele. */
export function orgTags(orgId: string, limit = 24): Array<{ tag: string; count: number }> {
  try {
    return getSqlite()
      .prepare(
        `SELECT json_each.value AS tag, count(*) AS n
         FROM envelopes, json_each(envelopes.tags)
         WHERE envelopes.org_id = ?
         GROUP BY json_each.value
         ORDER BY n DESC, tag ASC
         LIMIT ?`,
      )
      .all(orgId, limit)
      .map((r) => {
        const row = r as { tag: string; n: number };
        return { tag: String(row.tag), count: Number(row.n) };
      });
  } catch {
    return [];
  }
}

/** Câte plicuri au pornit din fiecare șablon și când a fost folosit ultima dată. */
export function templateUsage(orgId: string): Record<string, { count: number; lastUsedAt: string | null }> {
  try {
    const rows = getSqlite()
      .prepare(
        `SELECT template_id AS id, count(*) AS n, max(created_at) AS last
         FROM envelopes WHERE org_id = ? AND template_id IS NOT NULL
         GROUP BY template_id`,
      )
      .all(orgId) as Array<{ id: string; n: number; last: number | null }>;
    const out: Record<string, { count: number; lastUsedAt: string | null }> = {};
    for (const r of rows) {
      const last = r.last == null ? null : new Date(Number(r.last) < 1e12 ? Number(r.last) * 1000 : Number(r.last));
      out[r.id] = { count: Number(r.n), lastUsedAt: last && !Number.isNaN(last.getTime()) ? last.toISOString() : null };
    }
    return out;
  } catch {
    return {};
  }
}
