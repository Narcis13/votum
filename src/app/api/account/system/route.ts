import { apiHandler, requireAuth } from "@/lib/auth";
import { configuredChannels } from "@/lib/notify";
import { billingMode } from "@/lib/billing";
import { officeConversionAvailable } from "@/lib/pdf/convert";

/** Ce e configurat pe server (pentru avertismente în UI: mod outbox, facturare dev etc.). */
export const GET = apiHandler(async (req) => {
  await requireAuth(req);
  let officeConversion: boolean | null = null;
  try {
    officeConversion = Boolean(officeConversionAvailable());
  } catch {
    officeConversion = null;
  }
  return Response.json({
    channels: configuredChannels(),
    billingMode: billingMode(),
    officeConversion,
    environment: process.env.NODE_ENV === "production" ? "production" : "development",
  });
});
