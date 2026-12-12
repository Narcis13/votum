import { Suspense } from "react";
import { requireAuthContext } from "@/lib/auth";
import { envelopeStats, listEnvelopes } from "@/lib/envelopes";
import { DocumentsDashboard } from "@/components/envelopes/dashboard";
import { PAGE_SIZE, TABS, dashKey, parseDashQuery } from "@/components/envelopes/dash-query";
import { meInfo, orgTags } from "@/components/envelopes/server-data";

export default async function DocumentsPage({ searchParams }: PageProps<"/app">) {
  const ctx = await requireAuthContext();
  const sp = await searchParams;
  const query = parseDashQuery((k) => {
    const v = sp[k];
    return Array.isArray(v) ? v[0] : v;
  });
  const statuses = TABS.find((t) => t.value === query.tab)?.statuses ?? "";
  const list = listEnvelopes(ctx, {
    q: query.q || undefined,
    tag: query.tag || undefined,
    status: statuses || undefined,
    sort: query.sort,
    page: query.page,
    pageSize: PAGE_SIZE,
  });

  return (
    <Suspense>
      <DocumentsDashboard
        initialKey={dashKey(query)}
        initialList={list}
        initialStats={envelopeStats(ctx)}
        tags={orgTags(ctx.org.id, 16)}
        me={meInfo(ctx)}
      />
    </Suspense>
  );
}
