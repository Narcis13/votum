import { verifySignerOtp } from "@/lib/envelopes";
import { limit, metaOf, readJson, route } from "@/lib/envelopes/http";

/** POST /api/sign/:token/otp/verify — `{ code: "123456" }` */
export const POST = route(async (req: Request, { params }: { params: Promise<{ token: string }> }) => {
  const { token } = await params;
  limit(req, "otp-verify", 20, 10 * 60_000, token);
  const body = await readJson(req);
  return Response.json(verifySignerOtp(token, String(body.code ?? ""), await metaOf(req)));
});
