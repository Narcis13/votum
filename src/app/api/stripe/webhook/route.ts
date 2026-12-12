import { handleStripeEvent, verifyStripeSignature, type StripeEvent } from "@/lib/billing";

/** Webhook Stripe: semnătură verificată cu STRIPE_WEBHOOK_SECRET, apoi actualizare plan. */
export async function POST(req: Request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) {
    return Response.json({ error: "Webhook-ul Stripe nu este configurat" }, { status: 503 });
  }
  const payload = await req.text();
  if (!verifyStripeSignature(payload, req.headers.get("stripe-signature"), secret)) {
    return Response.json({ error: "Semnătură invalidă" }, { status: 400 });
  }
  let event: StripeEvent;
  try {
    event = JSON.parse(payload);
  } catch {
    return Response.json({ error: "JSON invalid" }, { status: 400 });
  }
  try {
    const result = await handleStripeEvent(event);
    return Response.json({ received: true, ...result });
  } catch (e) {
    console.error("[stripe webhook]", event.type, e);
    // 500 → Stripe reîncearcă
    return Response.json({ error: "Eroare la procesare" }, { status: 500 });
  }
}
