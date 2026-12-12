import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireAuthContext } from "@/lib/auth";
import { getTemplate } from "@/lib/templates";
import { Button, EmptyState } from "@/components/ui";
import { orgTags, planInfo, systemInfo } from "@/components/envelopes/server-data";
import { UseTemplate } from "@/components/templates/use-template";

export const metadata: Metadata = { title: "Folosește șablonul" };

export default async function UseTemplatePage({ params }: PageProps<"/app/templates/[id]/use">) {
  const ctx = await requireAuthContext();
  const { id } = await params;
  let tpl;
  try {
    tpl = getTemplate(ctx, id);
  } catch {
    notFound();
  }
  if (tpl.archivedAt) {
    return (
      <EmptyState
        title="Șablonul este arhivat"
        description={`Restaurează „${tpl.name}” din lista de șabloane arhivate ca să-l folosești.`}
        action={<Button href="/app/templates?archived=1">Șabloane arhivate</Button>}
      />
    );
  }
  return <UseTemplate key={tpl.id} template={tpl} plan={planInfo(ctx)} system={systemInfo()} tagSuggestions={orgTags(ctx.org.id).map((t) => t.tag)} />;
}
