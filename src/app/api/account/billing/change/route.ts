import { z } from "zod";
import { apiHandler, parseJson, requireSessionAuth } from "@/lib/auth";
import { changePlan } from "@/lib/billing";

const bodySchema = z.object({
  plan: z.enum(["personal", "business", "pro", "enterprise"]),
  cycle: z.enum(["monthly", "yearly"]).optional(),
  seats: z.number().int().min(1).max(500).optional(),
});

/**
 * Schimbă planul / ciclul / locurile.
 *  - mode "dev": aplicat instant; mode "stripe": `url` către Checkout (abonament nou)
 *    sau `updated: true` (abonament existent actualizat cu proratare).
 *  - plan "personal": mereu permis (anulează abonamentul Stripe, dacă există).
 */
export const POST = apiHandler(async (req) => {
  const ctx = await requireSessionAuth(req);
  const body = await parseJson(req, bodySchema);
  return Response.json(await changePlan(ctx, body));
});
