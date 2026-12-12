import type { Metadata } from "next";
import { headers } from "next/headers";
import { ApiView } from "@/components/account/api-view";
import { PageHeader } from "@/components/ui";
import { canManageOrg, requireAuthContext } from "@/lib/auth";
import { appUrl } from "@/lib/paths";
import { API_OVERAGE_RON, getPlan } from "@/lib/plans";

export const metadata: Metadata = { title: "API și webhooks" };

export default async function ApiSettingsPage() {
  const ctx = await requireAuthContext();
  // URL-ul real: cel configurat, altfel gazda cererii (ex. serverul de dezvoltare pe alt port).
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const proto = h.get("x-forwarded-proto") ?? (host && /^(localhost|127\.|\[::1\])/.test(host) ? "http" : "https");
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL ? appUrl() : host ? `${proto}://${host}` : appUrl();
  return (
    <>
      <PageHeader
        title="API și webhooks"
        description="Integrează DeAcord în aplicațiile tale: chei API pentru trimitere, webhook-uri pentru statusuri."
      />
      <ApiView
        baseUrl={baseUrl}
        canManage={canManageOrg(ctx)}
        apiEnabled={ctx.plan.features.api}
        webhooksEnabled={ctx.plan.features.webhooks}
        overageRon={API_OVERAGE_RON}
        includedSends={getPlan("pro").limits.apiSendsIncluded}
      />
    </>
  );
}
