import { getEnvelopeDetail, removeSigner, updateSigner } from "@/lib/envelopes";
import { metaOf, readJson, requireAuth, route } from "@/lib/envelopes/http";

type Ctx = { params: Promise<{ id: string; signerId: string }> };

/** PATCH /api/v1/envelopes/:id/signers/:signerId — `{ name?, email?, phone?, channel?, otpChannel?, order?, role? }` */
export const PATCH = route(async (req: Request, { params }: Ctx) => {
  const ctx = await requireAuth(req);
  const { id, signerId } = await params;
  await updateSigner(ctx, id, signerId, await readJson(req), await metaOf(req));
  return Response.json(getEnvelopeDetail(ctx, id));
});

/** DELETE /api/v1/envelopes/:id/signers/:signerId */
export const DELETE = route(async (req: Request, { params }: Ctx) => {
  const ctx = await requireAuth(req);
  const { id, signerId } = await params;
  await removeSigner(ctx, id, signerId, await metaOf(req));
  return Response.json(getEnvelopeDetail(ctx, id));
});
