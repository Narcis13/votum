import { apiHandler, destroySession } from "@/lib/auth";

export const POST = apiHandler(async () => {
  await destroySession();
  return Response.json({ ok: true });
});
