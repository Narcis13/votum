import { apiHandler, requireSessionAuth } from "@/lib/auth";
import { createPortalSession } from "@/lib/billing";

/** URL către Stripe Billing Portal (facturi, card, date de facturare). */
export const POST = apiHandler(async (req) => {
  const ctx = await requireSessionAuth(req);
  return Response.json(await createPortalSession(ctx));
});
