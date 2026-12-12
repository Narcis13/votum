import { apiHandler, requireSessionAuth } from "@/lib/auth";
import { billingMode, catalog, contactEmail, serializeBilling } from "@/lib/billing";
import { getUsage } from "@/lib/usage";
import { TRIAL_DAYS, API_OVERAGE_RON } from "@/lib/plans";

export const GET = apiHandler(async (req) => {
  const ctx = await requireSessionAuth(req);
  return Response.json({
    mode: billingMode(),
    plans: catalog(),
    current: serializeBilling(ctx.org),
    effectivePlan: ctx.plan.id,
    usage: getUsage(ctx.org, ctx.plan),
    trialDays: TRIAL_DAYS,
    apiOverageRon: API_OVERAGE_RON,
    contactEmail: contactEmail(),
    canManage: ctx.role === "owner" || ctx.role === "admin",
  });
});
