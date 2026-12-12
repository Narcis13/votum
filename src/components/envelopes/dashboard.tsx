"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent } from "react";
import {
  Badge,
  Button,
  Chip,
  ConfirmDialog,
  Dropdown,
  EmptyState,
  KpiCard,
  Message,
  PageHeader,
  Pagination,
  QuotaBar,
  RelativeTime,
  SearchInput,
  Select,
  Skeleton,
  StatusBadge,
  Tabs,
  cx,
  initials,
  useToast,
} from "@/components/ui";
import { api, errorMessage } from "@/lib/client/api";
import { formatDate, plural } from "@/lib/client/format";
import { remindEnvelope, remindToast, VoidDialog } from "./actions";
import { autoPlaceSignatures } from "./autoplace";
import { formatHours } from "./labels";
import type { EnvelopeDetail, EnvelopeList, EnvelopeListItem, EnvelopeStats, Me } from "./types";
import { SORTS, TABS, apiParamsOf as apiParams, dashKey, parseDashQuery, urlParams, type DashQuery, type SortValue, type TabValue } from "./dash-query";

/* -------------------------------------------------------------- utilitare */

function lastActivity(e: EnvelopeListItem) {
  return e.completedAt ?? e.voidedAt ?? e.sentAt ?? e.createdAt;
}

const SIGNER_RING: Record<string, string> = {
  signed: "border-ok text-ok",
  declined: "border-danger text-danger",
  viewed: "border-accent text-accent",
  notified: "border-line-strong text-muted",
  pending: "border-line text-faint",
};

const SIGNER_WORD: Record<string, string> = {
  signed: "a semnat",
  declined: "a refuzat",
  viewed: "a deschis",
  notified: "notificat",
  pending: "în așteptare",
};

function SignerProgress({ e }: { e: EnvelopeListItem }) {
  const signing = e.signers.filter((s) => s.role === "signer");
  const shown = signing.slice(0, 4);
  const extra = signing.length - shown.length;
  if (!signing.length) return <span className="text-sm text-faint">fără semnatari</span>;
  const summary = signing.map((s) => `${s.name}: ${SIGNER_WORD[s.status] ?? s.status}`).join(", ");
  return (
    <span className="flex min-w-0 items-center gap-2.5" title={summary}>
      <span className="flex flex-none -space-x-1.5" aria-hidden>
        {shown.map((s) => (
          <span
            key={s.id}
            className={cx(
              "inline-grid h-6 w-6 place-items-center rounded-full border bg-elev text-[9px] font-semibold tracking-[0.02em]",
              SIGNER_RING[s.status] ?? SIGNER_RING.pending,
            )}
          >
            {s.status === "signed" ? "✓" : s.status === "declined" ? "✕" : initials(s.name)}
          </span>
        ))}
        {extra > 0 && (
          <span className="inline-grid h-6 min-w-6 place-items-center rounded-full border border-line bg-elev px-1 text-[9px] text-muted">
            +{extra}
          </span>
        )}
      </span>
      <span className="num whitespace-nowrap text-sm text-muted">
        <span className="sr-only">{summary}. </span>
        {e.status === "draft"
          ? plural(e.progress.total, "semnatar", "semnatari")
          : `${e.progress.signed}/${e.progress.total} ${e.progress.total === 1 ? "semnat" : "semnate"}`}
      </span>
    </span>
  );
}

/* --------------------------------------------------------------- KPI-uri */

function Kpis({ stats }: { stats: EnvelopeStats | null }) {
  if (!stats) {
    return (
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="card flex flex-col gap-2 px-4 py-3.5">
            <Skeleton width="60%" height={10} />
            <Skeleton width="40%" height={26} />
          </div>
        ))}
      </div>
    );
  }
  const m = stats.thisMonth;
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <KpiCard
        label="În așteptare"
        value={stats.counts.sent.toLocaleString("ro-RO")}
        sub={stats.awaitingSignatures ? plural(stats.awaitingSignatures, "semnătură de primit", "semnături de primit") : "nicio semnătură de primit"}
      />
      <KpiCard
        label="Finalizate luna aceasta"
        value={m.completed.toLocaleString("ro-RO")}
        sub={`din ${plural(m.envelopesSent, "trimis", "trimise")}`}
      />
      <KpiCard
        label="Timp mediu de semnare"
        value={formatHours(stats.averageCompletionHours)}
        sub={stats.averageCompletionHours == null ? "apare după primul document semnat" : "de la trimitere la ultima semnătură"}
      />
      <div className="card flex min-w-0 flex-col gap-1 px-4 py-3.5">
        <div className="eyebrow truncate">Trimise luna aceasta</div>
        <div className="num text-kpi font-bold leading-[1.15] tracking-[-0.01em]">
          {m.envelopesSent.toLocaleString("ro-RO")}
          {m.envelopesLimit != null && <span className="text-lg font-semibold text-muted"> / {m.envelopesLimit}</span>}
        </div>
        {m.envelopesLimit != null ? (
          <QuotaBar
            value={m.envelopesSent}
            max={m.envelopesLimit}
            valueLabel={m.envelopesRemaining ? plural(m.envelopesRemaining, "rămas", "rămase") : "limită atinsă"}
            label={`Planul ${stats.plan.name}`}
          />
        ) : (
          <div className="text-xs text-muted">Planul {stats.plan.name} · nelimitat</div>
        )}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------- acțiuni */

type RowAction = (e: EnvelopeListItem) => void;

function RowMenu({
  e,
  onRemind,
  onDuplicate,
  onVoid,
  onDelete,
  compact,
}: {
  e: EnvelopeListItem;
  onRemind: RowAction;
  onDuplicate: RowAction;
  onVoid: RowAction;
  onDelete: RowAction;
  compact?: boolean;
}) {
  const href = e.status === "draft" ? `/app/new?draft=${e.id}` : `/app/envelopes/${e.id}`;
  return (
    <Dropdown
      align="end"
      label={`Acțiuni pentru „${e.title}”`}
      minWidth={210}
      trigger={
        <button
          type="button"
          aria-label={`Acțiuni pentru „${e.title}”`}
          className={cx(
            "grid cursor-pointer place-items-center rounded-md text-md text-muted transition-colors duration-[120ms] hover:bg-hover hover:text-text",
            compact ? "h-8 w-8" : "h-7 w-7",
          )}
        >
          ⋯
        </button>
      }
      items={[
        { label: e.status === "draft" ? "Continuă editarea" : "Deschide", href },
        ...(e.status === "sent" ? [{ label: "Amintește semnatarilor", onSelect: () => onRemind(e) }] : []),
        { label: "Duplică", description: "Ciornă nouă cu aceleași documente", onSelect: () => onDuplicate(e) },
        ...(e.status === "completed"
          ? [{ label: "Descarcă PDF sigilat", href: `/api/v1/envelopes/${e.id}/download`, external: true }]
          : []),
        ...(e.status === "sent" || e.status === "draft" ? [{ type: "separator" as const }] : []),
        ...(e.status === "sent" ? [{ label: "Anulează…", tone: "danger" as const, onSelect: () => onVoid(e) }] : []),
        ...(e.status === "draft" ? [{ label: "Șterge ciorna…", tone: "danger" as const, onSelect: () => onDelete(e) }] : []),
      ]}
    />
  );
}

/* ------------------------------------------------------------------ listă */

function ListSkeleton() {
  return (
    <div className="card overflow-hidden" aria-busy="true" aria-label="Se încarcă documentele">
      {Array.from({ length: 6 }, (_, i) => (
        <div key={i} className="flex items-center gap-4 border-b border-line px-4 py-3.5 last:border-0">
          <div className="flex min-w-0 flex-1 flex-col gap-1.5">
            <Skeleton width={`${40 + ((i * 17) % 30)}%`} height={12} />
            <Skeleton width="22%" height={9} />
          </div>
          <Skeleton width={90} height={20} className="max-sm:hidden" />
          <Skeleton width={70} height={18} rounded="full" />
        </div>
      ))}
    </div>
  );
}

function rowHref(e: EnvelopeListItem) {
  return e.status === "draft" ? `/app/new?draft=${e.id}` : `/app/envelopes/${e.id}`;
}

function Tags({ tags, active, onTag }: { tags: string[]; active: string; onTag: (t: string) => void }) {
  if (!tags.length) return null;
  return (
    <span className="flex min-w-0 flex-wrap gap-1">
      {tags.slice(0, 3).map((t) => (
        <button
          key={t}
          type="button"
          onClick={(ev) => {
            ev.stopPropagation();
            onTag(t === active ? "" : t);
          }}
          className={cx(
            "inline-flex h-5 max-w-[140px] cursor-pointer items-center truncate rounded-[4px] border px-1.5 text-2xs transition-colors duration-[120ms]",
            t === active ? "border-accent text-accent" : "border-line text-muted hover:border-line-strong hover:text-text",
          )}
          title={t === active ? `Elimină filtrul „${t}”` : `Filtrează după „${t}”`}
        >
          {t}
        </button>
      ))}
      {tags.length > 3 && <span className="text-2xs text-faint">+{tags.length - 3}</span>}
    </span>
  );
}

function EnvelopeRows({
  rows,
  tag,
  onTag,
  actions,
}: {
  rows: EnvelopeListItem[];
  tag: string;
  onTag: (t: string) => void;
  actions: { onRemind: RowAction; onDuplicate: RowAction; onVoid: RowAction; onDelete: RowAction };
}) {
  const router = useRouter();
  const open = (ev: MouseEvent, e: EnvelopeListItem) => {
    if ((ev.target as HTMLElement).closest("a, button, [role=menu]")) return;
    if (window.getSelection()?.toString()) return;
    router.push(rowHref(e));
  };
  return (
    <>
      {/* desktop / tabletă */}
      <div className="card overflow-hidden max-lg:hidden">
        <table className="table w-full table-fixed">
          <thead>
            <tr>
              <th scope="col">Document</th>
              <th scope="col" className="w-[200px]">
                Semnatari
              </th>
              <th scope="col" className="w-[130px] max-xl:hidden">
                Activitate
              </th>
              <th scope="col" className="w-[112px]">
                Status
              </th>
              <th scope="col" className="w-[44px]">
                <span className="sr-only">Acțiuni</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((e) => (
              <tr key={e.id} onClick={(ev) => open(ev, e)} className="cursor-pointer">
                <td className="min-w-0">
                  <Link href={rowHref(e)} className="block truncate font-semibold text-text hover:text-accent" title={e.title}>
                    {e.title}
                  </Link>
                  <span className="mt-0.5 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
                    <span className="num">{plural(e.documentsCount, "fișier", "fișiere")}</span>
                    {e.testMode && <Badge tone="warn">test</Badge>}
                    <Tags tags={e.tags} active={tag} onTag={onTag} />
                  </span>
                </td>
                <td>
                  <SignerProgress e={e} />
                </td>
                <td className="text-sm text-muted max-xl:hidden">
                  <RelativeTime date={lastActivity(e)} />
                </td>
                <td>
                  <StatusBadge kind="envelope" status={e.status} />
                </td>
                <td className="!px-1 text-right">
                  <RowMenu e={e} {...actions} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* mobil: carduri */}
      <ul className="grid gap-2 sm:grid-cols-2 lg:hidden">
        {rows.map((e) => (
          <li key={e.id} className="card flex flex-col gap-2.5 p-3" onClick={(ev) => open(ev, e)}>
            <div className="flex items-start gap-2">
              <div className="min-w-0 flex-1">
                <Link href={rowHref(e)} className="line-clamp-2 font-semibold leading-snug text-text">
                  {e.title}
                </Link>
                <span className="num mt-0.5 block text-xs text-muted">
                  {plural(e.documentsCount, "fișier", "fișiere")} · <RelativeTime date={lastActivity(e)} />
                </span>
              </div>
              <RowMenu e={e} {...actions} compact />
            </div>
            <div className="flex items-center justify-between gap-3">
              <SignerProgress e={e} />
              <StatusBadge kind="envelope" status={e.status} />
            </div>
            {e.tags.length > 0 && <Tags tags={e.tags} active={tag} onTag={onTag} />}
          </li>
        ))}
      </ul>
    </>
  );
}

/* ---------------------------------------------------------------- pagina */

export function DocumentsDashboard({
  initialKey,
  initialList,
  initialStats,
  tags,
  me,
}: {
  initialKey: string;
  initialList: EnvelopeList;
  initialStats: EnvelopeStats;
  tags: Array<{ tag: string; count: number }>;
  me: Me;
}) {
  const router = useRouter();
  const toast = useToast();
  const sp = useSearchParams();
  const query = useMemo(() => parseDashQuery((k) => sp.get(k)), [sp]);
  const key = dashKey(query);

  const [data, setData] = useState<{ key: string; list: EnvelopeList; v: number }>({ key: initialKey, list: initialList, v: 0 });
  const [error, setError] = useState<{ key: string; message: string } | null>(null);
  const [version, setVersion] = useState(0);
  const [stats, setStats] = useState<EnvelopeStats>(initialStats);
  const [voiding, setVoiding] = useState<EnvelopeListItem | null>(null);
  const [deleting, setDeleting] = useState<EnvelopeListItem | null>(null);
  const [demoBusy, setDemoBusy] = useState(false);
  const searchRef = useRef<HTMLInputElement | null>(null);

  // încărcare la schimbarea URL-ului (filtre, back/forward) sau după o acțiune
  useEffect(() => {
    if (data.key === key && data.v === version) return;
    const ctrl = new AbortController();
    api<EnvelopeList>(`/api/v1/envelopes?${apiParams(query).toString()}`, { signal: ctrl.signal }).then(
      (list) => {
        setData({ key, list, v: version });
        setError(null);
      },
      (e) => {
        if (ctrl.signal.aborted) return;
        setError({ key, message: errorMessage(e, "Lista nu s-a putut încărca.") });
      },
    );
    return () => ctrl.abort();
  }, [key, version, query, data.key, data.v]);

  const refresh = useCallback(() => {
    setVersion((v) => v + 1);
    api<EnvelopeStats>("/api/v1/envelopes/stats").then(setStats, () => {});
  }, []);

  const loading = (data.key !== key || data.v !== version) && error?.key !== key;
  const list = data.list;

  const navigate = useCallback((patch: Partial<DashQuery>, mode: "push" | "replace" = "push") => {
    const cur = parseDashQuery((k) => new URLSearchParams(window.location.search).get(k));
    const next = { ...cur, ...patch };
    if (!("page" in patch)) next.page = 1;
    const qs = urlParams(next).toString();
    const url = qs ? `?${qs}` : window.location.pathname;
    if (mode === "push") window.history.pushState(null, "", url);
    else window.history.replaceState(null, "", url);
  }, []);

  /* --- acțiuni pe rând */
  const actions = {
    onRemind: async (e: EnvelopeListItem) => {
      try {
        const t = remindToast(await remindEnvelope(e.id));
        toast.show({ ...t });
        refresh();
      } catch (err) {
        toast.error("Reamintirea nu a plecat", errorMessage(err));
      }
    },
    onDuplicate: async (e: EnvelopeListItem) => {
      try {
        const d = await api<EnvelopeDetail>(`/api/v1/envelopes/${e.id}/duplicate`, { method: "POST" });
        toast.success("Copie creată", "Ai o ciornă nouă cu aceleași documente și semnatari.");
        router.push(`/app/new?draft=${d.id}`);
      } catch (err) {
        toast.error("Nu am putut duplica", errorMessage(err));
      }
    },
    onVoid: (e: EnvelopeListItem) => setVoiding(e),
    onDelete: (e: EnvelopeListItem) => setDeleting(e),
  };

  async function startDemo() {
    setDemoBusy(true);
    try {
      const blob = await fetch("/sample-contract.pdf").then((r) => {
        if (!r.ok) throw new Error("Contractul demo nu este disponibil.");
        return r.blob();
      });
      const form = new FormData();
      form.append("files", new File([blob], "Contract demo.pdf", { type: "application/pdf" }));
      form.append(
        "data",
        JSON.stringify({
          title: "Contract demo",
          message: "Un document de probă: semnează-l ca să vezi tot fluxul, de la invitație la PDF-ul sigilat.",
          signers: [{ name: me.name, email: me.email, channel: "link" }],
        }),
      );
      const d = await api<EnvelopeDetail>("/api/v1/envelopes", { method: "POST", formData: form });
      const doc = d.documents[0];
      const signer = d.signers[0];
      if (doc && signer) {
        try {
          const placed = await autoPlaceSignatures(doc, [signer.id], []);
          await api(`/api/v1/envelopes/${d.id}/fields`, {
            method: "PUT",
            json: {
              fields: placed.map((f) => ({
                documentId: f.documentId,
                signerId: f.partyId,
                type: f.type,
                page: f.page,
                x: f.x,
                y: f.y,
                width: f.width,
                height: f.height,
                required: f.required,
              })),
            },
          });
        } catch {
          // fără câmp precompletat: îl plasează utilizatorul în editor
        }
      }
      router.push(`/app/new?draft=${d.id}`);
    } catch (e) {
      toast.error("Nu am putut crea documentul demo", errorMessage(e));
      setDemoBusy(false);
    }
  }

  const filtered = Boolean(query.q || query.tag || query.tab !== "all");
  const totalAll = list.counts.all;
  const noDocsAtAll = !query.q && !query.tag && totalAll === 0;
  const rows = list.data;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        className="!mb-0"
        title="Documente"
        description="Tot ce ai trimis la semnat, cu statusul fiecărui semnatar."
        actions={
          <Button variant="primary" href="/app/new">
            Trimite la semnat
          </Button>
        }
      />

      {noDocsAtAll && !loading ? (
        <EmptyState
          title="Niciun document încă"
          description="Încarcă un PDF, adaugă semnatarii și trimite-l la semnat. Durează câteva minute, iar semnatarii nu au nevoie de cont."
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Button variant="primary" href="/app/new">
                Trimite primul document
              </Button>
              <Button onClick={startDemo} loading={demoBusy}>
                Încearcă cu un contract demo
              </Button>
            </div>
          }
          footnote="În contractul demo tu ești singurul semnatar: îl semnezi și vezi PDF-ul sigilat. Contează în limita lunară doar dacă îl trimiți."
        />
      ) : (
        <>
          <Kpis stats={stats} />

          <div className="flex flex-col gap-3">
            <Tabs
              label="Filtrează după status"
              value={query.tab}
              onValueChange={(v) => navigate({ tab: v as TabValue })}
              items={TABS.map((t) => ({
                value: t.value,
                label: t.label,
                count:
                  t.value === "all"
                    ? list.counts.all
                    : t.value === "closed"
                      ? list.counts.voided + list.counts.expired
                      : list.counts[t.value as "draft" | "sent" | "completed" | "declined"],
              }))}
            />
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <SearchInput
                key={query.q === "" ? "empty" : "q"}
                ref={searchRef}
                defaultValue={query.q}
                onSearch={(q) => navigate({ q: q.trim() }, "replace")}
                delay={300}
                placeholder="Caută după titlu, nume, email sau telefon"
                label="Caută documente"
                shortcut="/"
                className="min-w-0 flex-1"
              />
              <Select
                aria-label="Ordonează"
                value={query.sort}
                onChange={(ev) => navigate({ sort: ev.target.value as SortValue })}
                options={SORTS.map((s) => ({ value: s.value, label: s.label }))}
                className="sm:w-48"
              />
            </div>
            {(tags.length > 0 || query.tag) && (
              <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filtrează după etichetă">
                <span className="mr-1 text-xs text-muted">Etichete</span>
                {query.tag && !tags.some((t) => t.tag === query.tag) && (
                  <Chip active onClick={() => navigate({ tag: "" })}>
                    {query.tag} ✕
                  </Chip>
                )}
                {tags.slice(0, 12).map((t) => (
                  <Chip key={t.tag} active={query.tag === t.tag} onClick={() => navigate({ tag: query.tag === t.tag ? "" : t.tag })}>
                    {t.tag}
                    <span className="num ml-1 text-faint">{t.count}</span>
                  </Chip>
                ))}
              </div>
            )}
          </div>

          {error?.key === key ? (
            <Message
              tone="error"
              title="Lista nu s-a putut încărca"
              action={
                <Button size="sm" onClick={() => setVersion((v) => v + 1)}>
                  Reîncearcă
                </Button>
              }
            >
              {error.message}
            </Message>
          ) : loading && data.key !== key ? (
            <ListSkeleton />
          ) : rows.length === 0 ? (
            <div className="card px-6 py-10 text-center">
              <p className="text-md font-semibold">
                {query.q ? `Nimic pentru „${query.q}”` : filtered ? "Niciun document aici" : "Niciun document"}
              </p>
              <p className="mx-auto mt-1 max-w-md text-sm text-muted">
                {query.q || query.tag
                  ? "Încearcă alt termen sau elimină filtrele. Căutarea include titlul și numele, emailul sau telefonul semnatarilor."
                  : `Nu ai documente cu statusul „${TABS.find((t) => t.value === query.tab)?.label}”.`}
              </p>
              {filtered && (
                <Button className="mt-4" size="sm" onClick={() => navigate({ q: "", tag: "", tab: "all" })}>
                  Elimină filtrele
                </Button>
              )}
            </div>
          ) : (
            <div className={cx("flex flex-col gap-3 transition-opacity duration-[120ms]", loading && "opacity-60")}>
              <EnvelopeRows rows={rows} tag={query.tag} onTag={(t) => navigate({ tag: t })} actions={actions} />
              <Pagination
                page={list.pagination.page}
                pageCount={list.pagination.totalPages}
                total={list.pagination.total}
                pageSize={list.pagination.pageSize}
                onPageChange={(p) => {
                  navigate({ page: p });
                  window.scrollTo({ top: 0 });
                }}
              />
            </div>
          )}
          {stats.thisMonth.envelopesLimit != null && stats.thisMonth.envelopesRemaining === 0 && (
            <Message
              tone="warn"
              title="Ai atins limita lunară de documente"
              action={
                <Button size="sm" href="/app/settings/billing">
                  Vezi planurile
                </Button>
              }
            >
              Poți pregăti ciorne; le trimiți după ce limita se resetează pe {formatDate(nextMonth(stats.thisMonth.periodStart))} sau după upgrade.
            </Message>
          )}
        </>
      )}

      {voiding && (
        <VoidDialog
          open
          onClose={() => setVoiding(null)}
          envelopeId={voiding.id}
          title={voiding.title}
          onVoided={() => {
            toast.success("Document anulat", "Semnatarii nu mai pot semna.");
            refresh();
          }}
        />
      )}
      <ConfirmDialog
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        onConfirm={async () => {
          if (!deleting) return;
          await api(`/api/v1/envelopes/${deleting.id}`, { method: "DELETE" });
          toast.success("Ciorna a fost ștearsă");
          refresh();
        }}
        title="Ștergi ciorna?"
        description={deleting ? `„${deleting.title}” și documentele încărcate se șterg definitiv.` : undefined}
        confirmLabel="Șterge ciorna"
        tone="danger"
      />
    </div>
  );
}

function nextMonth(periodStart: string) {
  const d = new Date(periodStart);
  return new Date(d.getFullYear(), d.getMonth() + 1, d.getDate());
}
