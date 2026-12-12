import { runTick } from "@/lib/cron";
import { safeEqual } from "@/lib/crypto";

/** POST /api/cron/tick — pentru planificatoare externe. `Authorization: Bearer $CRON_SECRET`. */
export async function POST(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    return Response.json({ error: "CRON_SECRET nu este configurat pe server", code: "cron_disabled" }, { status: 503 });
  }
  const given = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim();
  if (!given || !safeEqual(given, secret)) {
    return Response.json({ error: "Neautorizat", code: "unauthorized" }, { status: 401 });
  }
  return Response.json(await runTick());
}
