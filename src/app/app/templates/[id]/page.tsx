import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireAuthContext } from "@/lib/auth";
import { getTemplate } from "@/lib/templates";
import { orgTags, planInfo, systemInfo } from "@/components/envelopes/server-data";
import { TemplateEditor } from "@/components/templates/template-editor";

export const metadata: Metadata = { title: "Editează șablonul" };

export default async function TemplatePage({ params }: PageProps<"/app/templates/[id]">) {
  const ctx = await requireAuthContext();
  const { id } = await params;
  let tpl;
  try {
    tpl = getTemplate(ctx, id);
  } catch {
    notFound();
  }
  return (
    <TemplateEditor
      key={tpl.id}
      initial={tpl}
      initialStep={tpl.fields.length ? 3 : 2}
      plan={planInfo(ctx)}
      system={systemInfo()}
      tagSuggestions={orgTags(ctx.org.id).map((t) => t.tag)}
    />
  );
}
