import { sendSignerOtp } from "@/lib/envelopes";
import { limit, metaOf, route } from "@/lib/envelopes/http";

/** POST /api/sign/:token/otp — trimite codul de confirmare (semnătură avansată). */
export const POST = route(async (req: Request, { params }: { params: Promise<{ token: string }> }) => {
  const { token } = await params;
  limit(req, "otp-send", 6, 10 * 60_000, token);
  return Response.json(await sendSignerOtp(token, await metaOf(req)));
});
