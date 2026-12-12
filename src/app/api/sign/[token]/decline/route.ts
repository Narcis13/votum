import { declineAsSigner } from "@/lib/envelopes";
import { limit, metaOf, readJson, route } from "@/lib/envelopes/http";

/** POST /api/sign/:token/decline — `{ reason }` */
export const POST = route(async (req: Request, { params }: { params: Promise<{ token: string }> }) => {
  const { token } = await params;
  limit(req, "decline", 5, 10 * 60_000, token);
  const body = await readJson(req);
  return Response.json(await declineAsSigner(token, body.reason, await metaOf(req)));
});
