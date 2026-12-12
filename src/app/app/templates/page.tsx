import type { Metadata } from "next";
import { Suspense } from "react";
import { requireAuthContext } from "@/lib/auth";
import { listTemplates } from "@/lib/templates";
import { planInfo, templateUsage } from "@/components/envelopes/server-data";
import { TemplatesList } from "@/components/templates/templates-list";

export const metadata: Metadata = { title: "Șabloane" };

export default async function TemplatesPage({ searchParams }: PageProps<"/app/templates">) {
  const ctx = await requireAuthContext();
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.slice(0, 200) : "";
  const archived = sp.archived === "1";
  const list = listTemplates(ctx, { q: q || undefined, archived, limit: 100 });
  const active = archived || q ? listTemplates(ctx, { limit: 1 }).total : list.total;
  return (
    <Suspense>
      <TemplatesList
        initial={list}
        initialKey={`${archived ? "a" : "n"}:${q}`}
        usage={templateUsage(ctx.org.id)}
        plan={planInfo(ctx)}
        activeCount={active}
      />
    </Suspense>
  );
}
