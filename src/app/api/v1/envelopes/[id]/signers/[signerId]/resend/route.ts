import { getEnvelopeDetail, resendSignerLink } from "@/lib/envelopes";
import { metaOf, readJson, requireAuth, route } from "@/lib/envelopes/http";

/** POST /api/v1/envelopes/:id/signers/:signerId/resend — `{ rotateToken?: boolean }` */
export const POST = route(async (req: Request, { params }: { params: Promise<{ id: string; signerId: string }> }) => {
  const ctx = await requireAuth(req);
  const { id, signerId } = await params;
  const body = await readJson(req);
  const res = await resendSignerLink(ctx, id, signerId, { rotateToken: body.rotateToken === true }, await metaOf(req));
  return Response.json({ delivery: res.delivery, envelope: getEnvelopeDetail(ctx, id) });
});
