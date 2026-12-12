"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Button, ConfirmDialog, Message, Spinner, Stepper, Tooltip, cx, useToast } from "@/components/ui";
import { api, errorMessage } from "@/lib/client/api";
import { plural } from "@/lib/client/format";
import { FieldEditor } from "@/components/editor/field-editor";
import type { EditorDocument, EditorParty } from "@/components/editor/types";
import { autoPlaceSignatures } from "../autoplace";
import { contactLine } from "../labels";
import { LeaveGuard } from "../leave-guard";
import type { EnvelopeDetail, Me, PlanInfo, SystemInfo } from "../types";
import { savedName, stateFromDetail, useEnvelopeDraft, type DraftState, type SaveStatus } from "./draft";
import { DocumentsStep, useUploads } from "./step-documents";
import { SendStep, SentState } from "./step-send";
import { SignersStep, hasErrors, signerErrors } from "./step-signers";

const STEPS = [{ label: "Documente" }, { label: "Semnatari" }, { label: "Câmpuri" }, { label: "Trimite" }];

export type WizardProps = {
  initial: DraftState;
  initialStep: number;
  plan: PlanInfo;
  system: SystemInfo;
  me: Me;
  tagSuggestions: string[];
};

export function SaveIndicator({ status, onRetry }: { status: SaveStatus; onRetry: () => void }) {
  if (status.kind === "error") {
    return (
      <span className="flex items-center gap-2 text-xs text-danger" role="status">
        <span aria-hidden>⚠</span> Nesalvat
        <button type="button" onClick={onRetry} className="cursor-pointer font-semibold underline underline-offset-2">
          Reîncearcă
        </button>
      </span>
    );
  }
  const label =
    status.kind === "saving" ? "Se salvează…" : status.kind === "pending" ? "Modificări nesalvate" : status.kind === "saved" ? "Salvat" : "";
  return (
    <span
      role="status"
      aria-live="polite"
      className={cx("flex min-w-[110px] items-center gap-1.5 text-xs", status.kind === "saved" ? "text-muted" : "text-faint")}
    >
      {status.kind === "saved" && <span aria-hidden className="text-ok">✓</span>}
      {status.kind === "saving" && <Spinner size="sm" />}
      {label}
    </span>
  );
}

export function EnvelopeWizard({ initial, initialStep, plan, system, me, tagSuggestions }: WizardProps) {
  const router = useRouter();
  const toast = useToast();
  const draft = useEnvelopeDraft(initial, { tagsAllowed: plan.features.tags });
  const { state, status } = draft;
  const [rawStep, setStep] = useState(initialStep);
  const [showErrors, setShowErrors] = useState<Record<number, boolean>>({});
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState<EnvelopeDetail | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [placing, setPlacing] = useState(false);

  const uploads = useUploads({
    getEnvelopeId: () => draft.get().envelopeId,
    getTitle: () => draft.get().settings.title,
    onUploaded: (detail) => {
      const first = !draft.get().envelopeId;
      draft.attach(detail);
      if (first) {
        const url = new URL(window.location.href);
        url.searchParams.delete("template");
        url.searchParams.set("draft", detail.id);
        window.history.replaceState(window.history.state, "", url.pathname + url.search);
        if (!draft.get().settings.title.trim()) draft.apply((s) => ({ ...s, settings: { ...s.settings, title: detail.title } }));
      }
    },
  });

  const docs = state.docs;
  // fără documente (ex. le-ai șters pe toate) singurul pas valid e primul
  const step = rawStep > 0 && !docs.length && !uploads.busy ? 0 : rawStep;
  const signers = state.signers;
  const signing = signers.filter((s) => s.role === "signer");
  const level = state.settings.signatureLevel;

  const signerProblems = signers.map((s) => signerErrors(s, level));
  const step1Valid = signing.length > 0 && signerProblems.every((e) => !hasErrors(e));
  const titleMissing = docs.length > 0 && !state.settings.title.trim();

  const problems = useMemo(() => {
    const out: Array<{ text: string; step: number }> = [];
    if (!docs.length) out.push({ text: "Adaugă cel puțin un document.", step: 0 });
    if (titleMissing) out.push({ text: "Documentul nu are titlu.", step: 0 });
    if (!signing.length) out.push({ text: "Adaugă cel puțin un semnatar.", step: 1 });
    signers.forEach((s, i) => {
      const e = signerErrors(s, level);
      const msg = e.name ?? e.email ?? e.phone ?? e.otp;
      if (msg) out.push({ text: `${savedName(s) || `Persoana ${i + 1}`}: ${msg.charAt(0).toLowerCase()}${msg.slice(1)}`, step: 1 });
    });
    return out;
  }, [docs.length, titleMissing, signing.length, signers, level]);

  const goTo = useCallback(
    (n: number) => {
      setStep(n);
      requestAnimationFrame(() => window.scrollTo({ top: 0 }));
    },
    [],
  );

  function next() {
    if (step === 0) {
      if (!docs.length) {
        setShowErrors((e) => ({ ...e, 0: true }));
        toast.error("Adaugă un document", "Încarcă cel puțin un fișier ca să continui.");
        return;
      }
      if (titleMissing) {
        setShowErrors((e) => ({ ...e, 0: true }));
        return;
      }
    }
    if (step === 1 && !step1Valid) {
      setShowErrors((e) => ({ ...e, 1: true }));
      if (!signing.length) toast.error("Adaugă un semnatar", "Cel puțin o persoană trebuie să semneze.");
      else {
        requestAnimationFrame(() => {
          const bad = document.querySelector<HTMLElement>("[aria-invalid='true']");
          bad?.focus();
        });
      }
      return;
    }
    goTo(Math.min(3, step + 1));
  }

  async function send() {
    if (problems.length) {
      setShowErrors({ 0: true, 1: true });
      toast.error("Mai sunt probleme de rezolvat", problems[0].text);
      return;
    }
    setSending(true);
    try {
      const ok = await draft.save();
      if (!ok) throw new Error("Modificările nu s-au salvat. Încearcă din nou.");
      const detail = await api<EnvelopeDetail>(`/api/v1/envelopes/${state.envelopeId}/send`, { method: "POST" });
      setSent(detail);
      window.scrollTo({ top: 0 });
      toast.success("Trimis la semnat", `${plural(signing.length, "semnatar", "semnatari")}.`);
    } catch (e) {
      toast.error("Nu am putut trimite", errorMessage(e));
    } finally {
      setSending(false);
    }
  }

  async function saveDraft() {
    const ok = await draft.save();
    if (ok) {
      toast.success("Ciorna e salvată", "O găsești în Documente → Ciorne.");
      router.push("/app?status=draft");
    } else toast.error("Ciorna nu s-a salvat", "Încearcă din nou.");
  }

  async function autoPlace(keys: string[]) {
    const last = docs[docs.length - 1];
    if (!last) return;
    setPlacing(true);
    try {
      const fields = await autoPlaceSignatures(last, keys, state.fields);
      draft.setFields(fields);
      toast.success(
        keys.length === 1 ? "Câmpul de semnătură a fost plasat" : `${keys.length} câmpuri de semnătură plasate`,
        "Pe ultima pagină. Le poți muta din pasul Câmpuri.",
      );
    } catch (e) {
      toast.error("Nu am putut plasa câmpurile", errorMessage(e));
    } finally {
      setPlacing(false);
    }
  }

  async function deleteDraft() {
    if (!state.envelopeId) return;
    await api(`/api/v1/envelopes/${state.envelopeId}`, { method: "DELETE" });
    toast.success("Ciorna a fost ștearsă");
    router.push("/app");
  }


  const editorDocs: EditorDocument[] = useMemo(
    () => docs.map((d) => ({ id: d.id, name: d.fileName, url: d.url, pageCount: d.pageCount })),
    [docs],
  );
  const parties: EditorParty[] = useMemo(
    () =>
      signers
        .filter((s) => s.role === "signer")
        .map((s, i) => ({
          id: s.key,
          label: savedName(s) || `Semnatar ${i + 1}`,
          hint: contactLine({ email: s.email, phone: s.phone }) || undefined,
        })),
    [signers],
  );

  const guardActive = uploads.busy || status.kind === "error" || sending;

  if (sent) {
    return <SentState detail={sent} onNew={() => router.push("/app/new")} />;
  }

  const header = (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <div className="min-w-0">
        <div className="eyebrow">Trimite la semnat</div>
        <h1 className="truncate text-xl font-bold leading-tight tracking-[-0.01em] sm:text-2xl" title={state.settings.title}>
          {state.settings.title.trim() || "Document nou"}
        </h1>
      </div>
      <div className="flex items-center gap-3">
        {state.envelopeId && <SaveIndicator status={status} onRetry={() => void draft.save()} />}
        {state.envelopeId && (
          <Button size="sm" variant="ghost" onClick={() => setDeleting(true)}>
            Șterge ciorna
          </Button>
        )}
      </div>
    </div>
  );

  const actions = (
    <div className="flex items-center justify-between gap-2">
      <div className="flex items-center gap-2">
        {step > 0 && (
          <Button onClick={() => goTo(step - 1)} leading={<span aria-hidden>←</span>}>
            Înapoi
          </Button>
        )}
      </div>
      <div className="flex items-center gap-2">
        {state.envelopeId && step < 3 && (
          <Button variant="ghost" className="max-sm:hidden" onClick={saveDraft}>
            Salvează ca ciornă
          </Button>
        )}
        {step < 3 ? (
          <Button variant="primary" onClick={next} disabled={step === 0 && uploads.busy} trailing={<span aria-hidden>→</span>}>
            {step === 0 && uploads.busy ? "Se încarcă…" : `Continuă la ${STEPS[step + 1].label.toLowerCase()}`}
          </Button>
        ) : (
          <>
            <Button variant="ghost" className="max-sm:hidden" onClick={saveDraft} disabled={sending}>
              Salvează ca ciornă
            </Button>
            <Button variant="primary" onClick={send} loading={sending} disabled={placing}>
              Trimite la semnat
            </Button>
          </>
        )}
      </div>
    </div>
  );

  const stepper = (
    <Stepper
      steps={STEPS}
      current={step}
      onStepClick={(i) => goTo(i)}
    />
  );

  const shared = (
    <>
      <LeaveGuard
        active={guardActive}
        description={
          uploads.busy
            ? "Un fișier încă se încarcă. Dacă pleci acum, încărcarea se oprește."
            : "Ultimele modificări nu s-au salvat. Dacă pleci acum, le pierzi."
        }
      />
      <ConfirmDialog
        open={deleting}
        onClose={() => setDeleting(false)}
        onConfirm={deleteDraft}
        title="Ștergi ciorna?"
        description="Documentele încărcate, semnatarii și câmpurile se șterg definitiv."
        confirmLabel="Șterge ciorna"
        tone="danger"
      />
    </>
  );

  if (step === 2) {
    // Editorul ocupă tot spațiul de lucru (sub bara de sus pe mobil, lângă meniul lateral pe desktop).
    return (
      <>
        {shared}
        <div className="fixed inset-x-0 bottom-0 top-12 z-20 flex flex-col bg-bg md:left-[208px] md:top-0">
          <div className="flex flex-none flex-wrap items-center gap-x-5 gap-y-2 border-b border-line px-3 py-2 sm:px-4">
            <div className="hidden min-w-0 lg:block">
              <div className="eyebrow">Trimite la semnat</div>
              <div className="max-w-[260px] truncate text-base font-semibold" title={state.settings.title}>
                {state.settings.title || "Document nou"}
              </div>
            </div>
            <div className="min-w-0 flex-1 max-sm:order-last max-sm:basis-full">{stepper}</div>
            <div className="ml-auto flex items-center gap-2">
              <SaveIndicator status={status} onRetry={() => void draft.save()} />
              <Button size="sm" onClick={() => goTo(1)}>
                <span aria-hidden>←</span>
                <span className="max-sm:sr-only">Înapoi</span>
              </Button>
              <Tooltip content={signing.some((s) => !state.fields.some((f) => f.partyId === s.key)) ? "Unii semnatari nu au câmpuri — poți continua oricum" : "Mesaj, reamintiri și trimitere"}>
                <Button size="sm" variant="primary" onClick={() => goTo(3)}>
                  Continuă <span aria-hidden>→</span>
                </Button>
              </Tooltip>
            </div>
          </div>
          <FieldEditor
            className="min-h-0 flex-1"
            documents={editorDocs}
            parties={parties}
            fields={state.fields}
            onChange={draft.setFields}
            emptyParties={
              <Button size="sm" onClick={() => goTo(1)}>
                Adaugă semnatari
              </Button>
            }
          />
        </div>
      </>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {shared}
      {header}
      {stepper}
      {status.kind === "error" && status.planLimit && (
        <Message tone="warn" title="Planul tău nu permite această setare">
          {status.message}{" "}
          <Link href="/app/settings/billing" className="link">
            Vezi planurile →
          </Link>
        </Message>
      )}
      <div className="min-h-[320px]">
        {step === 0 && (
          <DocumentsStep
            docs={docs}
            uploads={uploads}
            title={state.settings.title}
            onTitle={(title) => (state.envelopeId ? draft.setSettings({ title }) : draft.apply((s) => ({ ...s, settings: { ...s.settings, title } })))}
            titleError={showErrors[0] && titleMissing ? "Completează titlul." : null}
            plan={plan}
            system={system}
            envelopeId={state.envelopeId}
            fieldsOnDoc={(id) => state.fields.filter((f) => f.documentId === id).length}
            onDocsChange={draft.setDocs}
            onRemoved={(detail) => draft.attach(detail as EnvelopeDetail)}
          />
        )}
        {step === 1 && (
          <SignersStep
            signers={signers}
            settings={state.settings}
            plan={plan}
            system={system}
            me={me}
            showErrors={Boolean(showErrors[1])}
            onSigners={draft.setSigners}
            onSettings={draft.setSettings}
            fieldsFor={(key) => state.fields.filter((f) => f.partyId === key).length}
          />
        )}
        {step === 3 && (
          <SendStep
            settings={state.settings}
            docs={docs}
            signers={signers}
            fields={state.fields}
            plan={plan}
            tagSuggestions={tagSuggestions}
            onSettings={draft.setSettings}
            problems={problems}
            onAutoPlace={autoPlace}
            onGoTo={(n) => {
              setShowErrors((e) => ({ ...e, [n]: true }));
              goTo(n);
            }}
          />
        )}
      </div>
      <div className="sticky bottom-0 z-10 border-t border-line bg-bg py-3">
        {actions}
      </div>
    </div>
  );
}

/** `?template=<id>`: creează ciorna din șablon (o singură dată), apoi deschide asistentul. */
const pendingFromTemplate = new Map<string, Promise<EnvelopeDetail>>();

export function WizardFromTemplate({
  template,
  ...rest
}: Omit<WizardProps, "initial" | "initialStep"> & {
  template: { id: string; name: string; roles: Array<{ key: string; label: string; order: number }> };
}) {
  const [detail, setDetail] = useState<EnvelopeDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const key = `${template.id}#${attempt}`;
    let p = pendingFromTemplate.get(key);
    if (!p) {
      p = (async () => {
        const res = await api<{ envelopeId: string }>(`/api/v1/templates/${template.id}/send`, {
          method: "POST",
          json: {
            send: false,
            signers: template.roles.map((r) => ({ role: r.key, name: r.label, channel: "link" })),
          },
        });
        return api<EnvelopeDetail>(`/api/v1/envelopes/${res.envelopeId}`);
      })();
      pendingFromTemplate.set(key, p);
    }
    let alive = true;
    p.then(
      (d) => {
        if (!alive) return;
        window.history.replaceState(window.history.state, "", `/app/new?draft=${d.id}`);
        setDetail(d);
      },
      (e) => alive && setError(errorMessage(e, "Nu am putut porni din șablon.")),
    );
    return () => {
      alive = false;
    };
  }, [template, attempt]);

  if (error) {
    return (
      <Message
        tone="error"
        title={`Nu am putut folosi șablonul „${template.name}”`}
        action={
          <Button
            size="sm"
            onClick={() => {
              setError(null);
              setAttempt((a) => a + 1);
            }}
          >
            Reîncearcă
          </Button>
        }
      >
        {error}
      </Message>
    );
  }
  if (!detail) {
    return (
      <div className="flex items-center gap-3 py-10 text-base text-muted" aria-busy="true">
        <Spinner /> Pregătim documentul din șablonul „{template.name}”…
      </div>
    );
  }
  return <EnvelopeWizard {...rest} initial={stateFromDetail(detail)} initialStep={1} />;
}
