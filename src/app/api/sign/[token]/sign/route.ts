import { signAsSigner } from "@/lib/envelopes";
import { limit, metaOf, readJson, route } from "@/lib/envelopes/http";

/**
 * POST /api/sign/:token/sign
 * `{ signature: { type: "drawn"|"typed"|"uploaded", dataUrl?, typedName }, initials?: dataUrl,
 *    fields?: { [fieldId]: string | boolean }, consent: true }`
 */
export const POST = route(async (req: Request, { params }: { params: Promise<{ token: string }> }) => {
  const { token } = await params;
  limit(req, "sign", 10, 60_000, token);
  return Response.json(await signAsSigner(token, await readJson(req), await metaOf(req)));
});
