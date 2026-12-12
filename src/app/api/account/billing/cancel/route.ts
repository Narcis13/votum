import { apiHandler, requireSessionAuth } from "@/lib/auth";
import { cancelSubscription } from "@/lib/billing";

/** Anulează abonamentul: Stripe → la finalul perioadei; dev → imediat (Personal). */
export const POST = apiHandler(async (req) => {
  const ctx = await requireSessionAuth(req);
  return Response.json(await cancelSubscription(ctx));
});
