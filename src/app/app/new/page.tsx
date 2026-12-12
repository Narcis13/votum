import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { requireAuthContext } from "@/lib/auth";
import { getEnvelopeDetail } from "@/lib/envelopes";
import { getTemplate } from "@/lib/templates";
import { Button, EmptyState } from "@/components/ui";
import { meInfo, orgTags, planInfo, systemInfo } from "@/components/envelopes/server-data";
import { EnvelopeWizard, WizardFromTemplate } from "@/components/envelopes/wizard/wizard";
import { stateFromDetail, type DraftState } from "@/components/envelopes/wizard/draft-state";

export const metadata: Metadata = { title: "Trimite la semnat" };

function first(v: string | string[] | undefined) {
  return Array.isArray(v) ? v[0] : v;
}

export default async function NewEnvelopePage({ searchParams }: PageProps<"/app/new">) {
  const ctx = await requireAuthContext();
  const sp = await searchParams;
  const draftId = first(sp.draft);
  const templateId = first(sp.template);

  const common = {
    plan: planInfo(ctx),
    system: systemInfo(),
    me: meInfo(ctx),
    tagSuggestions: orgTags(ctx.org.id).map((t) => t.tag),
  };

  if (draftId) {
    let detail;
    try {
      detail = getEnvelopeDetail(ctx, draftId);
    } catch {
      notFound();
    }
    if (detail.status !== "draft") redirect(`/app/envelopes/${detail.id}`);
    const initial = stateFromDetail(detail);
    const step = !initial.docs.length ? 0 : !initial.signers.some((s) => s.role === "signer") ? 1 : 2;
    return <EnvelopeWizard key={detail.id} initial={initial} initialStep={step} {...common} />;
  }

  if (templateId) {
    let tpl;
    try {
      tpl = getTemplate(ctx, templateId);
    } catch {
      notFound();
    }
    if (tpl.archivedAt) {
      return (
        <EmptyState
          title="Șablonul este arhivat"
          description={`Dezarhivează „${tpl.name}” din lista de șabloane ca să-l folosești din nou.`}
          action={<Button href="/app/templates?archived=1">Vezi șabloanele arhivate</Button>}
        />
      );
    }
    return (
      <Suspense>
        <WizardFromTemplate
          key={tpl.id}
          template={{ id: tpl.id, name: tpl.name, roles: tpl.roles }}
          {...common}
        />
      </Suspense>
    );
  }

  const blank: DraftState = {
    envelopeId: null,
    docs: [],
    signers: [],
    fields: [],
    settings: {
      title: "",
      message: "",
      tags: [],
      signingOrder: "parallel",
      signatureLevel: "simple",
      reminderDays: ctx.org.defaultReminderDays ?? 0,
      expiresInDays: null,
    },
  };
  return <EnvelopeWizard key="new" initial={blank} initialStep={0} {...common} />;
}
