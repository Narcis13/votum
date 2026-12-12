import { getSigningSession } from "@/lib/envelopes";
import { limit, route } from "@/lib/envelopes/http";

type Ctx = { params: Promise<{ token: string }> };

/** GET /api/sign/:token — informațiile sesiunii de semnare (fără autentificare; tokenul e credențiala). */
export const GET = route(async (req: Request, { params }: Ctx) => {
  const { token } = await params;
  limit(req, "session", 120, 60_000, token);
  return Response.json(getSigningSession(token), { headers: { "Cache-Control": "no-store" } });
});
