"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Badge,
  Button,
  EmptyState,
  Field,
  FileDrop,
  Message,
  Modal,
  RadioGroup,
  Skeleton,
  Stepper,
  Switch,
  Textarea,
  cx,
  useToast,
} from "@/components/ui";
import { LoadError } from "@/components/account/shared";
import { useResource } from "@/components/account/use-resource";
import { api, errorMessage } from "@/lib/client/api";
import { formatDate, formatNumber, plural } from "@/lib/client/format";
import {
  CsvImportError,
  MAX_BULK_ROWS,
  emptyRow,
  importCsv,
  isRowEmpty,
  toApiRow,
  type GridRow,
  type SignerCells,
  type TemplateRole,
} from "./csv";

type Template = {
  id: string;
  name: string;
  description: string | null;
  signingOrder: string;
  signatureLevel: string;
  roles: TemplateRole[];
  documents?: { id: string; fileName: string; pageCount: number }[];
  archivedAt: string | null;
  updatedAt: string;
};

type Preview = {
  total: number;
  valid: number;
  invalid: number;
  rows: { row: number; title?: string; signers: unknown[]; errors: string[] }[];
};

type Validation = { byKey: Record<string, string[]>; valid: number; invalid: number; checkedKeys: string[] };

const STEPS = [{ label: "Șablon" }, { label: "Destinatari" }, { label: "Trimitere" }];

function sortedRoles(t: Template) {
  return [...t.roles].sort((a, b) => a.order - b.order);
}

export function BulkWizard({ initialTemplateId }: { initialTemplateId: string | null }) {
  const router = useRouter();
  const toast = useToast();
  const templates = useResource<{ data: Template[] }>("/api/v1/templates?limit=100");
  const list = useMemo(() => (templates.data?.data ?? []).filter((t) => !t.archivedAt), [templates.data]);

  const [step, setStep] = useState(0);
  const [templateId, setTemplateId] = useState<string | null>(initialTemplateId);
  const template = list.find((t) => t.id === templateId) ?? null;
  const roles = useMemo(() => (template ? sortedRoles(template) : []), [template]);

  const [rows, setRows] = useState<GridRow[]>([]);
  const [importInfo, setImportInfo] = useState<{ file: string; ignored: string[]; hasMessage: boolean } | null>(null);
  const [name, setName] = useState("");
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);

  // ?template=<id> valid → sari direct la destinatari (ajustare în timpul randării, o singură dată)
  const [autoDone, setAutoDone] = useState(false);
  if (!autoDone && templates.data) {
    setAutoDone(true);
    const t = initialTemplateId ? list.find((x) => x.id === initialTemplateId) : undefined;
    if (t) {
      setRows([emptyRow(sortedRoles(t))]);
      setStep(1);
    } else if (initialTemplateId) {
      setTemplateId(null);
    }
  }

  const filled = rows.filter((r) => !isRowEmpty(r));
  const dirty = filled.length > 0 && !sending;
  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirty]);

  /* ---------- validare pe server, cu debounce ---------- */
  const [validation, setValidation] = useState<Validation | null>(null);
  const [validating, setValidating] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const vseq = useRef(0);

  const validate = useCallback(
    async (current: GridRow[]): Promise<Validation | null> => {
      const subject = current.filter((r) => !isRowEmpty(r));
      const id = ++vseq.current;
      if (!templateId || subject.length === 0) {
        setValidation(null);
        setValidating(false);
        setValidationError(null);
        return null;
      }
      setValidating(true);
      try {
        const res = await api<Preview>("/api/v1/bulk/preview", {
          json: { templateId, rows: subject.map((r) => toApiRow(r, roles)) },
        });
        if (id !== vseq.current) return null;
        const byKey: Record<string, string[]> = {};
        res.rows.forEach((pr) => {
          const r = subject[pr.row - 1];
          if (r) byKey[r.key] = pr.errors;
        });
        const v = { byKey, valid: res.valid, invalid: res.invalid, checkedKeys: subject.map((r) => r.key) };
        setValidation(v);
        setValidationError(null);
        return v;
      } catch (e) {
        if (id === vseq.current) setValidationError(errorMessage(e));
        return null;
      } finally {
        if (id === vseq.current) setValidating(false);
      }
    },
    [templateId, roles],
  );

  useEffect(() => {
    if (step !== 1) return;
    const t = setTimeout(() => void validate(rows), 450);
    return () => clearTimeout(t);
  }, [rows, step, validate]);

  const stale =
    !validation ||
    validating ||
    validation.checkedKeys.length !== filled.length ||
    validation.checkedKeys.some((k, i) => k !== filled[i]?.key);

  /* ---------- acțiuni ---------- */
  function chooseTemplate(id: string) {
    if (id !== templateId) {
      const t = list.find((x) => x.id === id);
      setTemplateId(id);
      setRows(t ? [emptyRow(sortedRoles(t))] : []);
      setValidation(null);
      setImportInfo(null);
    }
  }

  function goSend() {
    if (!template) return;
    setName((n) => n || `${template.name} · ${formatDate(new Date(), { withYear: true })}`);
    setSendError(null);
    setStep(2);
  }

  async function send() {
    if (!template) return;
    setSending(true);
    setSendError(null);
    try {
      const v = (await validate(rows)) ?? validation;
      const valid = filled.filter((r) => v && (v.byKey[r.key]?.length ?? 1) === 0);
      if (valid.length === 0) {
        setSendError("Nu există niciun rând valid de trimis.");
        setSending(false);
        return;
      }
      const batch = await api<{ id: string }>("/api/v1/bulk", {
        json: { templateId: template.id, name: name.trim() || undefined, rows: valid.map((r) => toApiRow(r, roles)) },
      });
      toast.success("Trimiterea a pornit", `${plural(valid.length, "plic", "plicuri")} în lucru.`);
      router.push(`/app/bulk/${batch.id}`);
    } catch (e) {
      setSendError(errorMessage(e));
      setSending(false);
    }
  }

  if (templates.loading) {
    return (
      <div className="flex flex-col gap-4" aria-busy="true">
        <Skeleton height={28} width={360} />
        <div className="grid gap-3 sm:grid-cols-2">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="card h-[84px] p-4">
              <Skeleton width="50%" height={14} />
            </div>
          ))}
        </div>
      </div>
    );
  }
  if (templates.error && !templates.data) return <LoadError error={templates.error} onRetry={templates.reload} what="șabloanele" />;

  return (
    <div className="flex flex-col gap-6">
      <Stepper steps={STEPS} current={step} onStepClick={(i) => !sending && setStep(i)} />

      {step === 0 && (
        <TemplateStep
          list={list}
          value={templateId}
          onChange={chooseTemplate}
          invalidInitial={Boolean(initialTemplateId) && !templateId}
          onNext={() => {
            if (template && rows.length === 0) setRows([emptyRow(roles)]);
            setStep(1);
          }}
        />
      )}

      {step === 1 && template && (
        <RecipientsStep
          template={template}
          roles={roles}
          rows={rows}
          setRows={setRows}
          importInfo={importInfo}
          setImportInfo={setImportInfo}
          validation={validation}
          validating={validating}
          validationError={validationError}
          stale={stale}
          onBack={() => setStep(0)}
          onNext={goSend}
        />
      )}

      {step === 2 && template && (
        <ConfirmStep
          template={template}
          roles={roles}
          name={name}
          setName={setName}
          total={filled.length}
          valid={validation?.valid ?? 0}
          invalid={validation?.invalid ?? 0}
          sending={sending}
          error={sendError}
          onBack={() => setStep(1)}
          onSend={send}
        />
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ pas 1 */

function TemplateStep({
  list,
  value,
  onChange,
  onNext,
  invalidInitial,
}: {
  list: Template[];
  value: string | null;
  onChange: (id: string) => void;
  onNext: () => void;
  invalidInitial: boolean;
}) {
  if (list.length === 0) {
    return (
      <EmptyState
        title="Ai nevoie mai întâi de un șablon"
        description="Trimiterea în masă pornește de la un șablon: documentul și rolurile semnatarilor. Creează unul, apoi revino aici."
        action={
          <Button variant="primary" href="/app/templates">
            Mergi la șabloane
          </Button>
        }
      />
    );
  }
  return (
    <section className="flex flex-col gap-4" aria-labelledby="tpl-title">
      <div>
        <h2 id="tpl-title" className="text-lg font-semibold">
          Alege șablonul
        </h2>
        <p className="mt-0.5 text-sm text-muted">Fiecare rând din listă primește o copie a documentelor din șablon, ca plic separat.</p>
      </div>
      {invalidInitial && <Message tone="warn">Șablonul din link nu mai există sau a fost arhivat. Alege altul.</Message>}
      <RadioGroup
        name="template"
        label="Șablon"
        variant="cards"
        value={value ?? ""}
        onValueChange={onChange}
        options={list.map((t) => ({
          value: t.id,
          label: t.name,
          description: (
            <span className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
              <span>{sortedRoles(t).map((r) => r.label).join(" · ")}</span>
              {t.signatureLevel === "advanced" && <Badge tone="pillar">OTP</Badge>}
              {t.signingOrder === "sequential" && <Badge>în ordine</Badge>}
            </span>
          ),
          aside: (
            <span className="num text-xs text-muted">
              {plural(t.roles.length, "rol", "roluri")}
              {t.documents ? ` · ${plural(t.documents.length, "document", "documente")}` : ""}
            </span>
          ),
        }))}
      />
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
        <Link href="/app/templates" className="link text-sm">
          Gestionează șabloanele
        </Link>
        <Button variant="primary" disabled={!value} onClick={onNext} data-testid="bulk-next-template">
          Continuă →
        </Button>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ pas 2 */

const CHANNEL_OPTIONS = [
  { value: "", label: "Automat" },
  { value: "email", label: "Email" },
  { value: "sms", label: "SMS" },
  { value: "whatsapp", label: "WhatsApp" },
  { value: "link", label: "Doar link" },
];

function RecipientsStep({
  template,
  roles,
  rows,
  setRows,
  importInfo,
  setImportInfo,
  validation,
  validating,
  validationError,
  stale,
  onBack,
  onNext,
}: {
  template: Template;
  roles: TemplateRole[];
  rows: GridRow[];
  setRows: React.Dispatch<React.SetStateAction<GridRow[]>>;
  importInfo: { file: string; ignored: string[]; hasMessage: boolean } | null;
  setImportInfo: (v: { file: string; ignored: string[]; hasMessage: boolean } | null) => void;
  validation: Validation | null;
  validating: boolean;
  validationError: string | null;
  stale: boolean;
  onBack: () => void;
  onNext: () => void;
}) {
  const toast = useToast();
  const [files, setFiles] = useState<File[]>([]);
  const [fileError, setFileError] = useState<string | null>(null);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [onlyErrors, setOnlyErrors] = useState(false);
  const [showChannel, setShowChannel] = useState(() => rows.some((r) => Object.values(r.signers).some((s) => s.channel)));
  const filled = rows.filter((r) => !isRowEmpty(r));
  const invalidKeys = new Set(Object.entries(validation?.byKey ?? {}).filter(([, e]) => e.length).map(([k]) => k));

  async function onFiles(next: File[]) {
    setFiles(next);
    setFileError(null);
    const f = next[0];
    if (!f) return;
    try {
      const text = await f.text();
      const res = importCsv(text, roles);
      setRows(res.rows);
      setShowChannel((v) => v || res.rows.some((r) => Object.values(r.signers).some((s) => s.channel)));
      setImportInfo({ file: f.name, ignored: res.ignoredColumns, hasMessage: res.hasMessage });
      toast.success(`${plural(res.rows.length, "rând importat", "rânduri importate")}`, f.name);
    } catch (e) {
      setFileError(e instanceof CsvImportError ? e.message : `Nu am putut citi fișierul: ${errorMessage(e)}`);
    }
  }

  function update(key: string, patch: (r: GridRow) => GridRow) {
    setRows((rs) => rs.map((r) => (r.key === key ? patch(r) : r)));
  }

  function dropInvalid() {
    const n = invalidKeys.size;
    setRows((rs) => {
      const next = rs.filter((r) => !invalidKeys.has(r.key));
      return next.length ? next : [emptyRow(roles)];
    });
    setOnlyErrors(false);
    toast.info(`${plural(n, "rând eliminat", "rânduri eliminate")}`);
  }

  const visible = onlyErrors ? rows.filter((r) => invalidKeys.has(r.key)) : rows;
  const canContinue = !stale && !validationError && (validation?.valid ?? 0) > 0;

  return (
    <section className="flex flex-col gap-5" aria-labelledby="rcpt-title">
      <div className="flex flex-col gap-1">
        <h2 id="rcpt-title" className="text-lg font-semibold">
          Destinatari
        </h2>
        <p className="text-sm text-muted">
          Un rând = un plic separat din „{template.name}”. Încarcă un CSV, lipește din Excel sau completează direct în tabel.
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_280px]">
        <FileDrop
          files={files}
          onFilesChange={onFiles}
          accept=".csv,.txt,.tsv,text/csv"
          maxSizeMb={2}
          label="Trage aici fișierul CSV sau alege-l"
          hint="CSV cu antet · separator ; , sau TAB · până la 500 de rânduri · înlocuiește rândurile din tabel"
          error={fileError ?? undefined}
          hideList
        />
        <div className="card flex flex-col gap-2.5 p-4 text-sm">
          <div className="font-semibold">Coloanele așteptate</div>
          <code className="!whitespace-normal break-words text-xs leading-relaxed">
            {roles.length === 1
              ? "nume; email; telefon"
              : roles.map((r) => `${r.key}_nume; ${r.key}_email; ${r.key}_telefon`).join("; ")}
            ; titlu (opțional)
          </code>
          <div className="mt-auto flex flex-wrap gap-2">
            <Button size="sm" href={`/api/v1/templates/${template.id}/csv-sample`} download data-testid="csv-sample">
              ↓ Exemplu CSV
            </Button>
            <Button size="sm" onClick={() => setPasteOpen(true)}>
              Lipește rânduri
            </Button>
          </div>
        </div>
      </div>

      {importInfo && (importInfo.ignored.length > 0 || importInfo.hasMessage) && (
        <Message tone="info" title={`Din „${importInfo.file}”`} onDismiss={() => setImportInfo(null)}>
          {importInfo.ignored.length > 0 && (
            <p>
              {plural(importInfo.ignored.length, "Coloana ignorată", "Coloanele ignorate", { withCount: false })}:{" "}
              {importInfo.ignored.map((c) => `„${c}”`).join(", ")} — {importInfo.ignored.length === 1 ? "nu corespunde" : "nu corespund"} niciunui rol din șablon.
            </p>
          )}
          {importInfo.hasMessage && <p>Coloana „mesaj” nu se preia în tabel; folosește mesajul din șablon.</p>}
        </Message>
      )}

      {/* bara de stare */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between" aria-live="polite">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm" data-testid="bulk-summary">
          <span>
            <span className="num font-semibold">{formatNumber(filled.length)}</span> <span className="text-muted">{filled.length === 1 ? "rând" : "rânduri"}</span>
          </span>
          {validation && (
            <>
              <span className={cx(stale && "opacity-60")}>
                <span className="num font-semibold text-ok" data-testid="bulk-valid">
                  {formatNumber(validation.valid)}
                </span>{" "}
                <span className="text-muted">{validation.valid === 1 ? "valid" : "valide"}</span>
              </span>
              <span className={cx(stale && "opacity-60")}>
                <span className={cx("num font-semibold", validation.invalid ? "text-danger" : "text-muted")} data-testid="bulk-invalid">
                  {formatNumber(validation.invalid)}
                </span>{" "}
                <span className="text-muted">cu erori</span>
              </span>
            </>
          )}
          {validating && <span className="text-xs text-muted">Se verifică…</span>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Switch checked={showChannel} onCheckedChange={setShowChannel} label="Alege canalul" />
          {invalidKeys.size > 0 && (
            <>
              <Button size="sm" variant="ghost" onClick={() => setOnlyErrors((v) => !v)} aria-pressed={onlyErrors}>
                {onlyErrors ? "Toate rândurile" : "Doar cele cu erori"}
              </Button>
              <Button size="sm" variant="danger" onClick={dropInvalid} data-testid="bulk-drop-invalid">
                {invalidKeys.size === 1 ? "Elimină rândul invalid" : `Elimină cele ${plural(invalidKeys.size, "rând invalid", "rânduri invalide")}`}
              </Button>
            </>
          )}
        </div>
      </div>

      {validationError && <Message tone="error" title="Nu am putut verifica rândurile">{validationError}</Message>}

      <Grid
        roles={roles}
        rows={visible}
        showChannel={showChannel}
        errors={validation?.byKey ?? {}}
        indexOf={(k) => rows.findIndex((r) => r.key === k) + 1}
        onChange={update}
        onRemove={(key) =>
          setRows((rs) => {
            const next = rs.filter((r) => r.key !== key);
            return next.length ? next : [emptyRow(roles)];
          })
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <Button
          size="sm"
          onClick={() => setRows((rs) => [...rs, emptyRow(roles)])}
          disabled={rows.length >= MAX_BULK_ROWS}
          data-testid="bulk-add-row"
        >
          + Adaugă rând
        </Button>
        {rows.length >= MAX_BULK_ROWS && <span className="text-xs text-muted">Ai atins maximul de {MAX_BULK_ROWS} de rânduri.</span>}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
        <Button variant="ghost" onClick={onBack}>
          ← Șablon
        </Button>
        <div className="flex items-center gap-3">
          {!canContinue && filled.length > 0 && !validating && validation && validation.valid === 0 && (
            <span className="text-xs text-muted">Corectează cel puțin un rând.</span>
          )}
          <Button variant="primary" disabled={!canContinue} onClick={onNext} data-testid="bulk-next-recipients">
            Continuă{validation && !stale ? ` cu ${plural(validation.valid, "plic", "plicuri")}` : ""} →
          </Button>
        </div>
      </div>

      <PasteModal
        open={pasteOpen}
        roles={roles}
        onClose={() => setPasteOpen(false)}
        onRows={(added) => {
          setRows((rs) => {
            const base = rs.filter((r) => !isRowEmpty(r));
            return [...base, ...added].slice(0, MAX_BULK_ROWS);
          });
          toast.success(plural(added.length, "rând adăugat", "rânduri adăugate"));
        }}
      />
    </section>
  );
}

function CellInput({
  value,
  onChange,
  label,
  invalid,
  type = "text",
  className,
  testId,
}: {
  value: string;
  onChange: (v: string) => void;
  label: string;
  invalid?: boolean;
  type?: string;
  className?: string;
  testId?: string;
}) {
  return (
    <input
      type={type}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      aria-label={label}
      aria-invalid={invalid || undefined}
      spellCheck={false}
      data-testid={testId}
      className={cx(
        "h-8 w-full min-w-0 rounded-md border border-transparent bg-transparent px-2 text-sm outline-none transition-colors duration-[120ms] placeholder:text-faint hover:border-line focus:border-accent focus:bg-bg",
        invalid && "border-danger/50",
        className,
      )}
    />
  );
}

function Grid({
  roles,
  rows,
  showChannel,
  errors,
  indexOf,
  onChange,
  onRemove,
}: {
  roles: TemplateRole[];
  rows: GridRow[];
  showChannel: boolean;
  errors: Record<string, string[]>;
  indexOf: (key: string) => number;
  onChange: (key: string, patch: (r: GridRow) => GridRow) => void;
  onRemove: (key: string) => void;
}) {
  const multi = roles.length > 1;
  const cols = 1 + roles.length * (showChannel ? 4 : 3) + 2;
  const setSigner = (key: string, role: string, attr: keyof SignerCells, v: string) =>
    onChange(key, (r) => ({ ...r, signers: { ...r.signers, [role]: { ...r.signers[role], [attr]: v } } }));

  return (
    <div className="card min-w-0 overflow-x-auto" data-testid="bulk-grid">
      <table className="w-full border-collapse text-sm" style={{ minWidth: 200 + roles.length * (showChannel ? 560 : 440) }}>
        <thead>
          {multi && (
            <tr className="border-b border-line">
              <th className="w-10" />
              {roles.map((r) => (
                <th key={r.key} colSpan={showChannel ? 4 : 3} className="border-l border-line px-2 pb-1 pt-2 text-left text-xs font-semibold">
                  {r.label}
                </th>
              ))}
              <th colSpan={2} className="border-l border-line" />
            </tr>
          )}
          <tr className="border-b border-line text-left text-[11px] font-semibold uppercase tracking-[0.04em] text-muted">
            <th className="w-10 px-2 py-2 text-right font-semibold">#</th>
            {roles.map((r) => (
              <RoleHeads key={r.key} showChannel={showChannel} first />
            ))}
            <th className="border-l border-line px-3 py-2 font-semibold">Titlu (opțional)</th>
            <th className="w-10" />
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 && (
            <tr>
              <td colSpan={cols} className="px-4 py-8 text-center text-muted">
                Niciun rând cu erori.
              </td>
            </tr>
          )}
          {rows.map((r) => {
            const errs = errors[r.key];
            const bad = Boolean(errs?.length);
            const ok = errs && errs.length === 0;
            const n = indexOf(r.key);
            return (
              <RowFragment key={r.key}>
                <tr className={cx("align-middle", bad ? "bg-danger/[0.06]" : "", !bad && "border-b border-line")} data-testid="bulk-row" data-invalid={bad || undefined}>
                  <td className="px-2 py-1 text-right">
                    <span className={cx("num text-xs", bad ? "text-danger" : ok ? "text-ok" : "text-faint")} title={bad ? "Rând cu erori" : ok ? "Rând valid" : undefined}>
                      {bad ? "⚠" : ok ? "✓" : ""} {n}
                    </span>
                  </td>
                  {roles.map((role) => {
                    const s = r.signers[role.key];
                    const prefix = multi ? `${role.label}, ` : "";
                    return (
                      <RowFragment key={role.key}>
                        <td className="border-l border-line px-1 py-1">
                          <CellInput value={s.name} onChange={(v) => setSigner(r.key, role.key, "name", v)} label={`${prefix}nume, rândul ${n}`} testId="cell-name" />
                        </td>
                        <td className="px-1 py-1">
                          <CellInput type="email" value={s.email} onChange={(v) => setSigner(r.key, role.key, "email", v)} label={`${prefix}email, rândul ${n}`} testId="cell-email" />
                        </td>
                        <td className="px-1 py-1">
                          <CellInput type="tel" value={s.phone} onChange={(v) => setSigner(r.key, role.key, "phone", v)} label={`${prefix}telefon, rândul ${n}`} className="num" testId="cell-phone" />
                        </td>
                        {showChannel && (
                          <td className="px-1 py-1">
                            <select
                              value={s.channel}
                              onChange={(e) => setSigner(r.key, role.key, "channel", e.target.value)}
                              aria-label={`${prefix}canal, rândul ${n}`}
                              className="h-8 w-full rounded-md border border-transparent bg-transparent px-1.5 text-sm outline-none hover:border-line focus:border-accent focus:bg-bg"
                            >
                              {CHANNEL_OPTIONS.map((o) => (
                                <option key={o.value} value={o.value}>
                                  {o.label}
                                </option>
                              ))}
                              {s.channel && !CHANNEL_OPTIONS.some((o) => o.value === s.channel) && <option value={s.channel}>{s.channel}</option>}
                            </select>
                          </td>
                        )}
                      </RowFragment>
                    );
                  })}
                  <td className="border-l border-line px-1 py-1">
                    <CellInput value={r.title} onChange={(v) => onChange(r.key, (x) => ({ ...x, title: v }))} label={`Titlu, rândul ${n}`} />
                  </td>
                  <td className="px-1 py-1 text-right">
                    <button
                      type="button"
                      onClick={() => onRemove(r.key)}
                      aria-label={`Șterge rândul ${n}`}
                      title="Șterge rândul"
                      className="grid h-7 w-7 cursor-pointer place-items-center rounded-md text-muted hover:bg-hover hover:text-danger"
                    >
                      ✕
                    </button>
                  </td>
                </tr>
                {bad && (
                  <tr className="border-b border-line bg-danger/[0.06]">
                    <td />
                    <td colSpan={cols - 1} className="px-2 pb-2 pt-0 text-xs text-danger" data-testid="bulk-row-error">
                      {errs!.join(" · ")}
                    </td>
                  </tr>
                )}
              </RowFragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function RowFragment({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}

function RoleHeads({ showChannel }: { showChannel: boolean; first?: boolean }) {
  return (
    <>
      <th className="border-l border-line px-3 py-2 font-semibold">Nume</th>
      <th className="px-3 py-2 font-semibold">Email</th>
      <th className="px-3 py-2 font-semibold">Telefon</th>
      {showChannel && <th className="w-[120px] px-3 py-2 font-semibold">Canal</th>}
    </>
  );
}

function PasteModal({
  open,
  roles,
  onClose,
  onRows,
}: {
  open: boolean;
  roles: TemplateRole[];
  onClose: () => void;
  onRows: (rows: GridRow[]) => void;
}) {
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const order =
    roles.length === 1 ? "nume, email, telefon" : roles.map((r) => `${r.label}: nume, email, telefon`).join(" · ");

  function apply() {
    setError(null);
    const t = text.trim();
    if (!t) {
      setError("Lipește cel puțin un rând.");
      return;
    }
    try {
      onRows(importCsv(t, roles).rows);
    } catch (e) {
      if (!(e instanceof CsvImportError)) throw e;
      // fără antet: coloanele sunt în ordinea fixă
      const header = [
        ...(roles.length === 1 ? ["nume", "email", "telefon"] : roles.flatMap((r) => [`${r.key}_nume`, `${r.key}_email`, `${r.key}_telefon`])),
        "titlu",
      ];
      const delim = t.includes("\t") ? "\t" : t.split("\n")[0].includes(";") ? ";" : ",";
      try {
        onRows(importCsv(`${header.join(delim)}\n${t}`, roles).rows);
      } catch (e2) {
        setError(e2 instanceof CsvImportError ? e2.message : errorMessage(e2));
        return;
      }
    }
    setText("");
    onClose();
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Lipește rânduri"
      description="Copiază celulele din Excel, Google Sheets sau un CSV și lipește-le aici. Rândurile se adaugă la cele din tabel."
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Renunță
          </Button>
          <Button variant="primary" onClick={apply}>
            Adaugă rândurile
          </Button>
        </>
      }
    >
      <Textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={9}
        aria-label="Rânduri lipite"
        placeholder={`Andrei Popescu\tandrei@exemplu.ro\t0722123456\nMaria Ionescu\tmaria@exemplu.ro\t`}
        className="font-mono text-xs"
        invalid={Boolean(error)}
      />
      {error ? (
        <p className="mt-2 text-xs text-danger" role="alert">
          {error}
        </p>
      ) : (
        <p className="mt-2 text-xs text-muted">Cu sau fără antet. Fără antet, ordinea coloanelor este: {order}, apoi titlul (opțional).</p>
      )}
    </Modal>
  );
}

/* ------------------------------------------------------------------ pas 3 */

function ConfirmStep({
  template,
  roles,
  name,
  setName,
  total,
  valid,
  invalid,
  sending,
  error,
  onBack,
  onSend,
}: {
  template: Template;
  roles: TemplateRole[];
  name: string;
  setName: (v: string) => void;
  total: number;
  valid: number;
  invalid: number;
  sending: boolean;
  error: string | null;
  onBack: () => void;
  onSend: () => void;
}) {
  const me = useResource<{ usage: { envelopesThisMonth: number; limits: { envelopesPerMonth: number | null } } }>("/api/account/me");
  const limit = me.data?.usage.limits.envelopesPerMonth ?? null;
  const left = limit == null ? null : Math.max(0, limit - (me.data?.usage.envelopesThisMonth ?? 0));
  const over = left != null && valid > left;

  return (
    <section className="grid gap-6 lg:grid-cols-[1fr_320px]" aria-labelledby="confirm-title">
      <div className="flex flex-col gap-5">
        <div>
          <h2 id="confirm-title" className="text-lg font-semibold">
            Verifică și trimite
          </h2>
          <p className="mt-0.5 text-sm text-muted">Fiecare semnatar primește invitația pe canalul lui imediat după creare.</p>
        </div>
        <Field
          label="Numele trimiterii"
          hint="Doar pentru tine — apare în lista trimiterilor în masă."
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={200}
          data-testid="bulk-name"
        />
        {invalid > 0 && (
          <Message tone="warn">
            {plural(invalid, "rând cu erori nu va fi trimis", "rânduri cu erori nu vor fi trimise")}. Te poți întoarce să{" "}
            {invalid === 1 ? "îl corectezi" : "le corectezi"}.
          </Message>
        )}
        {over && (
          <Message tone="error" title="Depășești limita lunară">
            Mai poți trimite {plural(left!, "plic", "plicuri")} luna aceasta. Rândurile peste limită vor eșua.{" "}
            <Link href="/app/settings/billing" className="link">
              Vezi planurile
            </Link>
          </Message>
        )}
        {error && <Message tone="error" title="Trimiterea nu a pornit">{error}</Message>}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
          <Button variant="ghost" onClick={onBack} disabled={sending}>
            ← Destinatari
          </Button>
          <Button variant="primary" size="lg" onClick={onSend} loading={sending} disabled={valid === 0} data-testid="bulk-send">
            Trimite {plural(valid, "plic", "plicuri")}
          </Button>
        </div>
      </div>

      <aside className="card flex flex-col gap-3 p-4 text-sm" aria-label="Rezumat">
        <div className="eyebrow">Rezumat</div>
        <dl className="flex flex-col gap-2.5">
          <Row label="Șablon" value={template.name} />
          <Row label="Semnatari pe plic" value={roles.map((r) => r.label).join(", ")} />
          <Row label="Rânduri" value={formatNumber(total)} />
          <Row label="Plicuri de trimis" value={<span className="font-semibold text-ok">{formatNumber(valid)}</span>} />
          {invalid > 0 && <Row label="Excluse (cu erori)" value={<span className="text-danger">{formatNumber(invalid)}</span>} />}
          {left != null && <Row label="Rămase luna aceasta" value={formatNumber(left)} />}
        </dl>
        <p className="border-t border-line pt-3 text-xs text-muted">
          Fiecare plic se numără în consumul lunar al organizației. Trimiterile în masă nu consumă din trimiterile API incluse în plan.
        </p>
      </aside>
    </section>
  );
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="text-muted">{label}</dt>
      <dd className="num min-w-0 text-right">{value}</dd>
    </div>
  );
}
