import { envelopeStats } from "@/lib/envelopes";
import { requireAuth, route } from "@/lib/envelopes/http";

/** GET /api/v1/envelopes/stats — plicuri pe status + consumul lunii curente. */
export const GET = route(async (req: Request) => {
  const ctx = await requireAuth(req);
  return Response.json(envelopeStats(ctx));
});
