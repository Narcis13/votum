"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Badge,
  Button,
  ConfirmDialog,
  Field,
  Message,
  RadioGroup,
  SegmentedControl,
  Stepper,
  TagInput,
  useToast,
} from "@/components/ui";
import { api, ApiError, errorMessage } from "@/lib/client/api";
import { plural } from "@/lib/client/format";
import { FieldEditor } from "@/components/editor/field-editor";
import type { EditorDocument, EditorField, EditorParty } from "@/components/editor/types";
import { LeaveGuard } from "@/components/envelopes/leave-guard";
import type { PlanInfo, SystemInfo, TemplateDetail } from "@/components/envelopes/types";
import type { DraftDoc, SaveStatus } from "@/components/envelopes/wizard/draft-state";
import { DocumentsStep, useUploads } from "@/components/envelopes/wizard/step-documents";
import { SaveIndicator } from "@/components/envelopes/wizard/wizard";

const STEPS = [{ label: "Documente" }, { label: "Roluri" }, { label: "Câmpuri" }, { label: "Setări" }];

type Role = { key: string; label: string; order: number };

type State = {
  id: string | null;
  name: string;
  description: string;
  message: string;
  signingOrder: "parallel" | "sequential";
  signatureLevel: "simple" | "advanced";
  tags: string[];
  roles: Role[];
  docs: DraftDoc[];
  fields: EditorField[];
};

type MetaKey = "name" | "description" | "message" | "signingOrder" | "signatureLevel" | "tags" | "roles";

function fromDetail(t: TemplateDetail): State {
  return {
    id: t.id,
    name: t.name,
    description: t.description ?? "",
    message: t.message ?? "",
    signingOrder: t.signingOrder,
    signatureLevel: t.signatureLevel,
    tags: t.tags,
    roles: [...t.roles].sort((a, b) => a.order - b.order),
    docs: t.documents.map((d) => ({ id: d.id, fileName: d.fileName, pageCount: d.pageCount, sizeBytes: d.sizeBytes, url: d.url })),
    fields: t.fields.map((f) => ({
      id: f.id,
      documentId: f.documentId,
      partyId: f.roleKey,
      type: f.type as EditorField["type"],
      page: f.page,
      x: f.x,
      y: f.y,
      width: f.width,
      height: f.height,
      required: f.required,
      label: f.label,
    })),
  };
}

export const BLANK_TEMPLATE: State = {
  id: null,
  name: "",
  description: "",
  message: "",
  signingOrder: "parallel",
  signatureLevel: "simple",
  tags: [],
  roles: [{ key: "semnatar", label: "Semnatar", order: 1 }],
  docs: [],
  fields: [],
};

function nextRoleKey(roles: Role[]) {
  let n = roles.length + 1;
  const keys = new Set(roles.map((r) => r.key));
  while (keys.has(`rol_${n}`)) n++;
  return `rol_${n}`;
}

/** Salvare automată: metadate prin PATCH, câmpuri prin PUT, câte o cerere pe rând. */
function useTemplateDraft(initial: State) {
  const [state, setState] = useState(initial);
  const [status, setStatus] = useState<SaveStatus>({ kind: "idle" });
  const ref = useRef(initial);
  const dirty = useRef<{ meta: Set<MetaKey>; fields: boolean }>({ meta: new Set(), fields: false });
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const running = useRef<Promise<boolean> | null>(null);

  const apply = useCallback((fn: (s: State) => State) => {
    ref.current = fn(ref.current);
    setState(ref.current);
  }, []);
  const get = useCallback(() => ref.current, []);

  const flush = useCallback(async (): Promise<boolean> => {
    clearTimeout(timer.current);
    while (running.current) await running.current;
    const s = ref.current;
    if (!s.id) return true;
    const d = dirty.current;
    if (!d.fields && d.meta.size === 0) return true;
    dirty.current = { meta: new Set(), fields: false };
    const body: Record<string, unknown> = {};
    for (const k of d.meta) {
      if (k === "name" && !s.name.trim()) continue;
      if (k === "roles") body.roles = s.roles.map((r, i) => ({ key: r.key, label: r.label.trim() || `Rol ${i + 1}`, order: i + 1 }));
      else if (k === "description" || k === "message") body[k] = s[k].trim() || null;
      else body[k] = k === "name" ? s.name.trim() : s[k];
    }
    setStatus({ kind: "saving" });
    const run = (async () => {
      try {
        if (Object.keys(body).length) await api(`/api/v1/templates/${s.id}`, { method: "PATCH", json: body });
        if (d.fields || d.meta.has("roles")) {
          const keys = new Set(ref.current.roles.map((r) => r.key));
          const docs = new Set(ref.current.docs.map((x) => x.id));
          await api(`/api/v1/templates/${s.id}/fields`, {
            method: "PUT",
            json: {
              fields: ref.current.fields
                .filter((f) => keys.has(f.partyId) && docs.has(f.documentId))
                .map((f) => ({
                  documentId: f.documentId,
                  roleKey: f.partyId,
                  type: f.type,
                  page: f.page,
                  x: f.x,
                  y: f.y,
                  width: f.width,
                  height: f.height,
                  required: f.required,
                  label: f.label,
                })),
            },
          });
        }
        const pending = dirty.current.fields || dirty.current.meta.size > 0;
        setStatus(pending ? { kind: "pending" } : { kind: "saved", at: Date.now() });
        return true;
      } catch (e) {
        for (const k of d.meta) dirty.current.meta.add(k);
        dirty.current.fields ||= d.fields;
        setStatus({ kind: "error", message: errorMessage(e, "Modificările nu s-au salvat."), planLimit: e instanceof ApiError && e.isPlanLimit });
        return false;
      }
    })();
    running.current = run;
    const ok = await run;
    running.current = null;
    return ok;
  }, []);

  const schedule = useCallback(
    (ms: number) => {
      clearTimeout(timer.current);
      setStatus((st) => (st.kind === "saving" ? st : { kind: "pending" }));
      timer.current = setTimeout(() => void flush(), ms);
    },
    [flush],
  );

  const setMeta = useCallback(
    (patch: Partial<Omit<State, "id" | "docs" | "fields">>) => {
      apply((s) => {
        const next = { ...s, ...patch };
        if (patch.roles) {
          const keys = new Set(patch.roles.map((r) => r.key));
          next.fields = s.fields.filter((f) => keys.has(f.partyId));
        }
        return next;
      });
      for (const k of Object.keys(patch) as MetaKey[]) dirty.current.meta.add(k);
      schedule(patch.name !== undefined || patch.message !== undefined || patch.description !== undefined || patch.roles ? 1200 : 500);
    },
    [apply, schedule],
  );

  const setFields = useCallback(
    (fields: EditorField[]) => {
      apply((s) => ({ ...s, fields }));
      dirty.current.fields = true;
      schedule(1500);
    },
    [apply, schedule],
  );

  useEffect(() => {
    const beacon = () => {
      const s = ref.current;
      if (!s.id || !dirty.current.fields) return;
      // ultima variantă a câmpurilor pleacă și dacă pagina se închide
      void flush();
    };
    window.addEventListener("pagehide", beacon);
    return () => {
      window.removeEventListener("pagehide", beacon);
      clearTimeout(timer.current);
      if (dirty.current.fields || dirty.current.meta.size) void flush();
    };
  }, [flush]);

  return { state, status, apply, get, setMeta, setFields, flush, hasUnsaved: () => dirty.current.fields || dirty.current.meta.size > 0 };
}

function RolesStep({
  roles,
  onRoles,
  fieldsFor,
  signingOrder,
  onSigningOrder,
  plan,
}: {
  roles: Role[];
  onRoles: (roles: Role[]) => void;
  fieldsFor: (key: string) => number;
  signingOrder: State["signingOrder"];
  onSigningOrder: (v: State["signingOrder"]) => void;
  plan: PlanInfo;
}) {
  const [removing, setRemoving] = useState<Role | null>(null);
  const max = plan.limits.signersPerEnvelope;
  const move = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= roles.length) return;
    const next = [...roles];
    [next[i], next[j]] = [next[j], next[i]];
    onRoles(next.map((r, k) => ({ ...r, order: k + 1 })));
  };
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <span className="text-sm font-semibold text-muted">Ordinea semnării</span>
        <SegmentedControl
          label="Ordinea semnării"
          value={signingOrder}
          onValueChange={(v) => onSigningOrder(v as State["signingOrder"])}
          options={[
            { value: "parallel", label: "Toți odată" },
            {
              value: "sequential",
              disabled: !plan.features.signingOrder,
              label: plan.features.signingOrder ? (
                "Pe rând"
              ) : (
                <>
                  Pe rând <Badge tone="accent" className="px-[5px] text-[9px]">{plan.unlocks.signingOrder ?? "Business"}</Badge>
                </>
              ),
            },
          ]}
        />
        <p className="text-xs text-muted">
          Rolurile sunt locuri goale: la folosirea șablonului completezi cine e fiecare. {signingOrder === "sequential" ? "Semnează în ordinea de mai jos." : ""}
        </p>
      </div>
      <ol className="flex flex-col gap-2">
        {roles.map((r, i) => (
          <li key={r.key} className="card flex items-center gap-3 px-3 py-2.5 sm:px-4">
            <span className="num grid h-6 w-6 flex-none place-items-center rounded-full border border-line-strong text-xs text-muted">{i + 1}</span>
            <label className="sr-only" htmlFor={`role-${r.key}`}>
              Numele rolului {i + 1}
            </label>
            <input
              id={`role-${r.key}`}
              className="input h-9 min-w-0 flex-1 py-0"
              value={r.label}
              maxLength={80}
              placeholder="ex. Client, Angajat, Reprezentant firmă"
              onChange={(e) => onRoles(roles.map((x) => (x.key === r.key ? { ...x, label: e.target.value } : x)))}
            />
            <span className="num hidden w-20 flex-none text-right text-xs text-muted sm:block">{plural(fieldsFor(r.key), "câmp", "câmpuri")}</span>
            <span className="flex flex-none items-center">
              <button
                type="button"
                aria-label={`Mută „${r.label}” mai sus`}
                disabled={i === 0}
                onClick={() => move(i, -1)}
                className="grid h-7 w-7 cursor-pointer place-items-center rounded-md text-muted hover:bg-hover hover:text-text disabled:cursor-not-allowed disabled:opacity-30"
              >
                ↑
              </button>
              <button
                type="button"
                aria-label={`Mută „${r.label}” mai jos`}
                disabled={i === roles.length - 1}
                onClick={() => move(i, 1)}
                className="grid h-7 w-7 cursor-pointer place-items-center rounded-md text-muted hover:bg-hover hover:text-text disabled:cursor-not-allowed disabled:opacity-30"
              >
                ↓
              </button>
              <button
                type="button"
                aria-label={`Elimină rolul „${r.label}”`}
                disabled={roles.length === 1}
                title={roles.length === 1 ? "Șablonul are nevoie de cel puțin un rol" : undefined}
                onClick={() => (fieldsFor(r.key) ? setRemoving(r) : onRoles(roles.filter((x) => x.key !== r.key)))}
                className="grid h-7 w-7 cursor-pointer place-items-center rounded-md text-[11px] text-muted hover:bg-hover hover:text-danger disabled:cursor-not-allowed disabled:opacity-30"
              >
                ✕
              </button>
            </span>
          </li>
        ))}
      </ol>
      <div className="flex items-center gap-3">
        <Button
          onClick={() => onRoles([...roles, { key: nextRoleKey(roles), label: `Rol ${roles.length + 1}`, order: roles.length + 1 }])}
          disabled={roles.length >= max}
          leading={<span aria-hidden>+</span>}
        >
          Adaugă rol
        </Button>
        {roles.length >= max && <span className="text-xs text-muted">Planul {plan.name} permite {max} semnatari per document.</span>}
      </div>
      <ConfirmDialog
        open={removing !== null}
        onClose={() => setRemoving(null)}
        onConfirm={() => {
          if (removing) onRoles(roles.filter((x) => x.key !== removing.key).map((x, k) => ({ ...x, order: k + 1 })));
        }}
        title={`Elimini rolul „${removing?.label ?? ""}”?`}
        description={
          removing
            ? fieldsFor(removing.key) === 1
              ? "Câmpul plasat pentru acest rol se șterge odată cu el."
              : `Cele ${plural(fieldsFor(removing.key), "câmp", "câmpuri")} plasate pentru acest rol se șterg odată cu el.`
            : undefined
        }
        confirmLabel="Elimină rolul"
        tone="danger"
      />
    </div>
  );
}

export function TemplateEditor({
  initial,
  plan,
  system,
  tagSuggestions,
  initialStep,
}: {
  initial: TemplateDetail | null;
  plan: PlanInfo;
  system: SystemInfo;
  tagSuggestions: string[];
  initialStep: number;
}) {
  const router = useRouter();
  const toast = useToast();
  const t = useTemplateDraft(initial ? fromDetail(initial) : BLANK_TEMPLATE);
  const { state, status } = t;
  const [rawStep, setStep] = useState(initialStep);
  const [titleErr, setTitleErr] = useState(false);
  const [archiving, setArchiving] = useState(false);
  const step = rawStep > 0 && !state.docs.length ? 0 : rawStep;

  const uploads = useUploads<TemplateDetail>({
    getEnvelopeId: () => t.get().id,
    getTitle: () => t.get().name,
    createUrl: "/api/v1/templates",
    addUrl: (id) => `/api/v1/templates/${id}/documents`,
    createFields: (form, title) => {
      const s = t.get();
      form.append("name", title);
      form.append("roles", JSON.stringify(s.roles.map((r, i) => ({ key: r.key, label: r.label.trim() || `Rol ${i + 1}`, order: i + 1 }))));
      form.append("signingOrder", s.signingOrder);
    },
    onUploaded: (detail) => {
      const created = !t.get().id;
      t.apply((s) => ({
        ...s,
        id: detail.id,
        name: s.name.trim() ? s.name : detail.name,
        docs: detail.documents.map((d) => ({ id: d.id, fileName: d.fileName, pageCount: d.pageCount, sizeBytes: d.sizeBytes, url: d.url })),
      }));
      if (created) {
        window.history.replaceState(window.history.state, "", `/app/templates/${detail.id}`);
        toast.success("Șablon creat", "Modificările se salvează automat.");
      }
    },
  });

  const editorDocs: EditorDocument[] = useMemo(
    () => state.docs.map((d) => ({ id: d.id, name: d.fileName, url: d.url, pageCount: d.pageCount })),
    [state.docs],
  );
  const parties: EditorParty[] = useMemo(
    () => state.roles.map((r, i) => ({ id: r.key, label: r.label.trim() || `Rol ${i + 1}` })),
    [state.roles],
  );
  const fieldsFor = (key: string) => state.fields.filter((f) => f.partyId === key).length;

  function goTo(n: number) {
    if (n > 0 && !state.docs.length) {
      toast.error("Adaugă un document", "Șablonul pornește de la cel puțin un fișier.");
      return;
    }
    if (n > 0 && !state.name.trim()) {
      setTitleErr(true);
      return;
    }
    setStep(n);
    requestAnimationFrame(() => window.scrollTo({ top: 0 }));
  }

  async function finish() {
    const ok = await t.flush();
    if (!ok) {
      toast.error("Șablonul nu s-a salvat", "Încearcă din nou.");
      return;
    }
    toast.success("Șablon salvat");
    router.push("/app/templates");
  }

  async function archive() {
    if (!state.id) return;
    await api(`/api/v1/templates/${state.id}`, { method: "PATCH", json: { archived: true } });
    toast.success("Șablon arhivat", "Îl găsești la Arhivate.");
    router.push("/app/templates");
  }

  const stepper = <Stepper steps={STEPS} current={step} onStepClick={goTo} />;
  const guard = (
    <LeaveGuard
      active={uploads.busy || status.kind === "error"}
      description={uploads.busy ? "Un fișier încă se încarcă." : "Ultimele modificări nu s-au salvat."}
    />
  );

  if (step === 2) {
    return (
      <>
        {guard}
        <div className="fixed inset-x-0 bottom-0 top-12 z-20 flex flex-col bg-bg md:left-[208px] md:top-0">
          <div className="flex flex-none flex-wrap items-center gap-x-5 gap-y-2 border-b border-line px-3 py-2 sm:px-4">
            <div className="hidden min-w-0 lg:block">
              <div className="eyebrow">Șablon</div>
              <div className="max-w-[260px] truncate text-base font-semibold">{state.name || "Șablon nou"}</div>
            </div>
            <div className="min-w-0 flex-1 max-sm:order-last max-sm:basis-full">{stepper}</div>
            <div className="ml-auto flex items-center gap-2">
              <SaveIndicator status={status} onRetry={() => void t.flush()} />
              <Button size="sm" onClick={() => goTo(1)}>
                <span aria-hidden>←</span>
                <span className="max-sm:sr-only">Înapoi</span>
              </Button>
              <Button size="sm" variant="primary" onClick={() => goTo(3)}>
                Continuă <span aria-hidden>→</span>
              </Button>
            </div>
          </div>
          <FieldEditor
            className="min-h-0 flex-1"
            documents={editorDocs}
            parties={parties}
            fields={state.fields}
            onChange={t.setFields}
            partiesTitle="Roluri"
          />
        </div>
      </>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {guard}
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <Link href="/app/templates" className="text-sm text-muted hover:text-text">
            ← Șabloane
          </Link>
          <h1 className="mt-1 truncate text-xl font-bold leading-tight tracking-[-0.01em] sm:text-2xl">
            {state.name.trim() || (state.id ? "Șablon fără nume" : "Șablon nou")}
          </h1>
        </div>
        <div className="flex items-center gap-3">
          {state.id && <SaveIndicator status={status} onRetry={() => void t.flush()} />}
          {state.id && (
            <Button size="sm" variant="ghost" onClick={() => setArchiving(true)}>
              Arhivează
            </Button>
          )}
        </div>
      </div>
      {stepper}
      {status.kind === "error" && (
        <Message tone="error" title="Modificările nu s-au salvat">
          {status.message}
        </Message>
      )}
      <div className="min-h-[300px]">
        {step === 0 && (
          <DocumentsStep
            kind="template"
            docs={state.docs}
            uploads={uploads}
            title={state.name}
            onTitle={(name) => {
              setTitleErr(false);
              if (state.id) t.setMeta({ name });
              else t.apply((s) => ({ ...s, name }));
            }}
            titleError={titleErr && !state.name.trim() ? "Dă un nume șablonului." : null}
            plan={plan}
            system={system}
            envelopeId={state.id}
            fieldsOnDoc={(id) => state.fields.filter((f) => f.documentId === id).length}
            onDocsChange={(docs) => t.apply((s) => ({ ...s, docs }))}
            onRemoved={(detail) =>
              t.apply((s) => ({
                ...s,
                docs: detail.documents.map((d) => ({ id: d.id, fileName: d.fileName, pageCount: d.pageCount, sizeBytes: d.sizeBytes, url: d.url })),
                fields: s.fields.filter((f) => detail.documents.some((d) => d.id === f.documentId)),
              }))
            }
          />
        )}
        {step === 1 && (
          <RolesStep
            roles={state.roles}
            onRoles={(roles) => t.setMeta({ roles })}
            fieldsFor={fieldsFor}
            signingOrder={state.signingOrder}
            onSigningOrder={(signingOrder) => t.setMeta({ signingOrder })}
            plan={plan}
          />
        )}
        {step === 3 && (
          <div className="grid gap-5 lg:max-w-2xl">
            <Field
              as="textarea"
              label="Descriere"
              optional
              rows={2}
              maxLength={2000}
              value={state.description}
              onChange={(e) => t.setMeta({ description: e.target.value })}
              hint="O vezi doar tu și echipa, în lista de șabloane."
            />
            <Field
              as="textarea"
              label="Mesaj implicit pentru semnatari"
              optional
              rows={4}
              maxLength={5000}
              value={state.message}
              onChange={(e) => t.setMeta({ message: e.target.value })}
              hint="Îl poți schimba la fiecare trimitere."
            />
            <RadioGroup
              name="tplLevel"
              label="Nivelul semnăturii"
              variant="cards"
              orientation="horizontal"
              value={state.signatureLevel}
              onValueChange={(v) => t.setMeta({ signatureLevel: v as State["signatureLevel"] })}
              options={[
                { value: "simple", label: "Simplă", description: "Semnează din link, fără cod." },
                {
                  value: "advanced",
                  label: "Avansată cu OTP",
                  description: "Cod de confirmare pe SMS sau email.",
                  disabled: !plan.features.advancedSignature,
                  aside: !plan.features.advancedSignature ? <Badge tone="accent">{plan.unlocks.advancedSignature ?? "Pro"}</Badge> : undefined,
                },
              ]}
            />
            <div className="flex flex-col gap-1.5">
              <label htmlFor="tpl-tags" className="text-sm font-semibold text-muted">
                Etichete <span className="ml-1 font-normal text-faint">opțional</span>
              </label>
              <TagInput
                id="tpl-tags"
                value={state.tags}
                onChange={(tags) => t.setMeta({ tags })}
                suggestions={tagSuggestions}
                maxTags={20}
                placeholder="Se aplică documentelor trimise din șablon"
              />
            </div>
          </div>
        )}
      </div>
      <div className="sticky bottom-0 z-10 flex items-center justify-between gap-2 border-t border-line bg-bg py-3">
        <div>
          {step > 0 && (
            <Button onClick={() => goTo(step - 1)} leading={<span aria-hidden>←</span>}>
              Înapoi
            </Button>
          )}
        </div>
        <div className="flex items-center gap-2">
          {step < 3 ? (
            <Button variant="primary" onClick={() => goTo(step + 1)} disabled={step === 0 && uploads.busy} trailing={<span aria-hidden>→</span>}>
              {step === 0 && uploads.busy ? "Se încarcă…" : `Continuă la ${STEPS[step + 1].label.toLowerCase()}`}
            </Button>
          ) : (
            <>
              {state.id && (
                <Button variant="ghost" href={`/app/templates/${state.id}/use`} className="max-sm:hidden">
                  Folosește șablonul
                </Button>
              )}
              <Button variant="primary" onClick={finish}>
                Gata
              </Button>
            </>
          )}
        </div>
      </div>
      <ConfirmDialog
        open={archiving}
        onClose={() => setArchiving(false)}
        onConfirm={archive}
        title="Arhivezi șablonul?"
        description="Nu mai apare în listă și nu mai poate fi folosit până îl dezarhivezi. Documentele deja trimise nu sunt afectate."
        confirmLabel="Arhivează"
      />
    </div>
  );
}
