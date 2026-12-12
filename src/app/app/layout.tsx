import type { Metadata } from "next";
import { eq } from "drizzle-orm";
import { AppShellFrame, type ShellBilling, type ShellOrg, type ShellRole } from "@/components/shell/app-shell";
import { requireAuthContext, type AuthContext } from "@/lib/auth";
import { getDb, schema } from "@/lib/db";
import { getPlan, TRIAL_DAYS } from "@/lib/plans";

export const metadata: Metadata = {
  title: { default: "Documente", template: "%s · DeAcord" },
  robots: { index: false, follow: false },
};

function billingFor(ctx: AuthContext): ShellBilling {
  const org = ctx.org;
  const stored = getPlan(org.plan);
  if (org.planStatus === "trialing") {
    const ends = org.trialEndsAt?.getTime() ?? 0;
    const left = Math.ceil((ends - Date.now()) / 86400000);
    if (left > 0) return { kind: "trial", daysLeft: left, totalDays: TRIAL_DAYS, planName: stored.name };
    return { kind: "trial-expired", planName: ctx.plan.name };
  }
  if (org.planStatus === "past_due") return { kind: "past-due", planName: stored.name };
  if (ctx.plan.id === "personal") return { kind: "free", planName: ctx.plan.name };
  return { kind: "active", planName: ctx.plan.name };
}

export default async function AppLayout({ children }: LayoutProps<"/app">) {
  const ctx = await requireAuthContext();

  const orgs: ShellOrg[] = getDb()
    .select({ id: schema.organizations.id, name: schema.organizations.name, role: schema.memberships.role })
    .from(schema.memberships)
    .innerJoin(schema.organizations, eq(schema.memberships.orgId, schema.organizations.id))
    .where(eq(schema.memberships.userId, ctx.user.id))
    .all()
    .map((o) => ({ ...o, role: o.role as ShellRole }))
    .sort((a, b) => a.name.localeCompare(b.name, "ro"));

  return (
    <AppShellFrame
      user={{ name: ctx.user.name, email: ctx.user.email }}
      org={{ id: ctx.org.id, name: ctx.org.name }}
      role={ctx.role}
      orgs={orgs}
      features={{
        bulkSend: ctx.plan.features.bulkSend,
        teams: ctx.plan.features.teams,
        api: ctx.plan.features.api,
      }}
      billing={billingFor(ctx)}
    >
      {children}
    </AppShellFrame>
  );
}
