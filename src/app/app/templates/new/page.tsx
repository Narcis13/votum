import type { Metadata } from "next";
import { requireAuthContext } from "@/lib/auth";
import { listTemplates } from "@/lib/templates";
import { Button, EmptyState } from "@/components/ui";
import { orgTags, planInfo, systemInfo } from "@/components/envelopes/server-data";
import { TemplateEditor } from "@/components/templates/template-editor";

export const metadata: Metadata = { title: "Șablon nou" };

export default async function NewTemplatePage() {
  const ctx = await requireAuthContext();
  const plan = planInfo(ctx);
  const max = plan.limits.templates;
  if (max != null && listTemplates(ctx, { limit: 1 }).total >= max) {
    return (
      <EmptyState
        title="Ai atins limita de șabloane"
        description={`Planul ${plan.name} include ${max === 1 ? "un șablon activ" : `${max} șabloane active`}. Arhivează unul existent sau treci pe un plan superior.`}
        action={
          <div className="flex flex-wrap justify-center gap-2">
            <Button variant="primary" href="/app/settings/billing">
              Vezi planurile
            </Button>
            <Button href="/app/templates">Înapoi la șabloane</Button>
          </div>
        }
      />
    );
  }
  return (
    <TemplateEditor
      initial={null}
      initialStep={0}
      plan={plan}
      system={systemInfo()}
      tagSuggestions={orgTags(ctx.org.id).map((t) => t.tag)}
    />
  );
}
