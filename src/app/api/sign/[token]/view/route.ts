import { markViewed } from "@/lib/envelopes";
import { limit, metaOf, route } from "@/lib/envelopes/http";

/** POST /api/sign/:token/view — marchează prima deschidere (audit + webhook envelope.viewed). */
export const POST = route(async (req: Request, { params }: { params: Promise<{ token: string }> }) => {
  const { token } = await params;
  limit(req, "view", 30, 60_000, token);
  return Response.json(markViewed(token, await metaOf(req)));
});
