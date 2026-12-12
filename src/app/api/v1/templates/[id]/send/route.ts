import { apiHandler, parseJson, requireAuth } from "@/lib/auth";
import { sendFromTemplate, templateSendSchema } from "@/lib/templates";

/**
 * „Folosește șablonul”: `{ title?, message?, signers: [{ role, name, email?, phone?, channel?, otpChannel? }],
 * tags?, send? (implicit true), reminderDays?, expiresInDays?, redirectUrl? }` → plic nou.
 */
export const POST = apiHandler(async (req, { params }: { params: Promise<{ id: string }> }) => {
  const ctx = await requireAuth(req);
  const { id } = await params;
  const body = await parseJson(req, templateSendSchema);
  const result = await sendFromTemplate(ctx, id, body);
  return Response.json(result, { status: 201 });
});
