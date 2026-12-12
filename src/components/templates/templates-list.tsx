"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import {
  Badge,
  Button,
  ConfirmDialog,
  Dropdown,
  EmptyState,
  Message,
  PageHeader,
  QuotaBar,
  RelativeTime,
  SearchInput,
  SegmentedControl,
  Skeleton,
  useToast,
} from "@/components/ui";
import { api, errorMessage } from "@/lib/client/api";
import { plural } from "@/lib/client/format";
import type { PlanInfo, TemplateDetail, TemplateList, TemplateListItem } from "@/components/envelopes/types";

export type TemplateUsage = Record<string, { count: number; lastUsedAt: string | null }>;

function keyOf(q: string, archived: boolean) {
  return `${archived ? "a" : "n"}:${q}`;
}

export function TemplatesList({
  initial,
  initialKey,
  usage,
  plan,
  activeCount,
}: {
  initial: TemplateList;
  initialKey: string;
  usage: TemplateUsage;
  plan: PlanInfo;
  activeCount: number;
}) {
  const router = useRouter();
  const toast = useToast();
  const sp = useSearchParams();
  const q = sp.get("q") ?? "";
  const archived = sp.get("archived") === "1";
  const key = keyOf(q, archived);
  const [data, setData] = useState({ key: initialKey, list: initial, v: 0 });
  const [version, setVersion] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [count, setCount] = useState(activeCount);
  const [deleting, setDeleting] = useState<TemplateListItem | null>(null);

  useEffect(() => {
    if (data.key === key && data.v === version) return;
    const ctrl = new AbortController();
    const p = new URLSearchParams({ limit: "100" });
    if (q) p.set("q", q);
    if (archived) p.set("archived", "1");
    api<TemplateList>(`/api/v1/templates?${p}`, { signal: ctrl.signal }).then(
      (list) => {
        setData({ key, list, v: version });
        setError(null);
        if (!archived && !q) setCount(list.total);
      },
      (e) => !ctrl.signal.aborted && setError(errorMessage(e)),
    );
    return () => ctrl.abort();
  }, [key, version, q, archived, data.key, data.v]);

  const nav = (patch: { q?: string; archived?: boolean }, mode: "push" | "replace" = "push") => {
    const p = new URLSearchParams(window.location.search);
    if (patch.q !== undefined) {
      if (patch.q) p.set("q", patch.q);
      else p.delete("q");
    }
    if (patch.archived !== undefined) {
      if (patch.archived) p.set("archived", "1");
      else p.delete("archived");
    }
    const url = p.toString() ? `?${p}` : window.location.pathname;
    window.history[mode === "push" ? "pushState" : "replaceState"](null, "", url);
  };

  const max = plan.limits.templates;
  const atLimit = max != null && count >= max;
  const loading = data.key !== key || data.v !== version;
  const list = data.list.data;

  async function duplicate(t: TemplateListItem) {
    try {
      const copy = await api<TemplateDetail>(`/api/v1/templates/${t.id}/duplicate`, { method: "POST" });
      toast.success("Copie creată", `„${copy.name}”`);
      router.push(`/app/templates/${copy.id}`);
    } catch (e) {
      toast.error("Nu am putut duplica", errorMessage(e));
    }
  }

  async function setArchived(t: TemplateListItem, value: boolean) {
    try {
      await api(`/api/v1/templates/${t.id}`, { method: "PATCH", json: { archived: value } });
      toast.success(value ? "Șablon arhivat" : "Șablon restaurat");
      setVersion((v) => v + 1);
      setCount((c) => c + (value ? -1 : 1));
    } catch (e) {
      toast.error(value ? "Nu am putut arhiva" : "Nu am putut restaura", errorMessage(e));
    }
  }

  const header = (
    <PageHeader
      className="!mb-0"
      title="Șabloane"
      description="Documente cu roluri și câmpuri gata plasate. Le completezi cu persoanele reale și trimiți în câteva secunde."
      actions={
        <Button variant="primary" href="/app/templates/new" disabled={atLimit}>
          Șablon nou
        </Button>
      }
    />
  );

  const empty = !q && !archived && data.key === key && list.length === 0;

  return (
    <div className="flex flex-col gap-5">
      {header}
      {max != null && (
        <div className="card flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:gap-6">
          <QuotaBar value={count} max={max} label={`Șabloane active · planul ${plan.name}`} className="min-w-0 flex-1" />
          {atLimit && (
            <span className="text-xs text-muted">
              Arhivează un șablon sau{" "}
              <Link href="/app/settings/billing" className="link">
                treci pe un plan superior
              </Link>{" "}
              ca să creezi altul.
            </span>
          )}
        </div>
      )}

      {empty ? (
        <EmptyState
          title="Niciun șablon încă"
          description="Încarcă o dată contractul tău standard, definește rolurile (ex. Client, Reprezentant) și plasează câmpurile. Apoi îl trimiți oricui doar completând numele și emailul."
          action={
            <Button variant="primary" href="/app/templates/new" disabled={atLimit}>
              Creează primul șablon
            </Button>
          }
        />
      ) : (
        <>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <SearchInput
              defaultValue={q}
              onSearch={(v) => nav({ q: v.trim() }, "replace")}
              placeholder="Caută după nume, descriere sau etichetă"
              label="Caută șabloane"
              className="min-w-0 flex-1"
            />
            <SegmentedControl
              label="Arată"
              value={archived ? "archived" : "active"}
              onValueChange={(v) => nav({ archived: v === "archived" })}
              options={[
                { value: "active", label: "Active" },
                { value: "archived", label: "Arhivate" },
              ]}
            />
          </div>

          {error ? (
            <Message
              tone="error"
              title="Lista nu s-a putut încărca"
              action={
                <Button size="sm" onClick={() => setVersion((v) => v + 1)}>
                  Reîncearcă
                </Button>
              }
            >
              {error}
            </Message>
          ) : loading && data.key !== key ? (
            <div className="grid gap-3 md:grid-cols-2">
              {Array.from({ length: 4 }, (_, i) => (
                <div key={i} className="card flex flex-col gap-2 p-4">
                  <Skeleton width="50%" height={12} />
                  <Skeleton width="80%" height={9} />
                  <Skeleton width="30%" height={9} />
                </div>
              ))}
            </div>
          ) : list.length === 0 ? (
            <div className="card px-6 py-10 text-center">
              <p className="text-md font-semibold">{q ? `Nimic pentru „${q}”` : "Niciun șablon arhivat"}</p>
              <p className="mt-1 text-sm text-muted">{q ? "Încearcă alt termen." : "Șabloanele arhivate apar aici și pot fi restaurate oricând."}</p>
            </div>
          ) : (
            <ul className="grid gap-3 md:grid-cols-2">
              {list.map((t) => {
                const u = usage[t.id];
                return (
                  <li key={t.id} className="card flex min-w-0 flex-col gap-3 p-4">
                    <div className="flex items-start gap-2">
                      <div className="min-w-0 flex-1">
                        <Link href={`/app/templates/${t.id}`} className="block truncate text-md font-semibold hover:text-accent">
                          {t.name}
                        </Link>
                        <p className="mt-0.5 line-clamp-2 text-sm text-muted">{t.description || "Fără descriere"}</p>
                      </div>
                      <Dropdown
                        align="end"
                        minWidth={220}
                        label={`Acțiuni pentru „${t.name}”`}
                        trigger={
                          <button
                            type="button"
                            aria-label={`Acțiuni pentru „${t.name}”`}
                            className="grid h-7 w-7 flex-none cursor-pointer place-items-center rounded-md text-md text-muted hover:bg-hover hover:text-text"
                          >
                            ⋯
                          </button>
                        }
                        items={[
                          { label: "Editează", href: `/app/templates/${t.id}` },
                          ...(t.archivedAt ? [] : [{ label: "Trimite în masă", description: "Din fișier CSV", href: `/app/bulk?template=${t.id}`, disabled: !plan.features.bulkSend }]),
                          { label: "Duplică", onSelect: () => duplicate(t), disabled: atLimit },
                          { type: "separator" as const },
                          t.archivedAt
                            ? { label: "Restaurează", onSelect: () => setArchived(t, false), disabled: atLimit }
                            : { label: "Arhivează", onSelect: () => setArchived(t, true) },
                          { label: "Șterge…", tone: "danger" as const, onSelect: () => setDeleting(t) },
                        ]}
                      />
                    </div>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
                      <span className="num">{plural(t.roles.length, "rol", "roluri")}</span>
                      <span aria-hidden>·</span>
                      <span className="num">{plural(t.documentCount, "document", "documente")}</span>
                      <span aria-hidden>·</span>
                      <span className="num">{plural(t.fieldCount, "câmp", "câmpuri")}</span>
                      {t.signingOrder === "sequential" && (
                        <>
                          <span aria-hidden>·</span>
                          <span>pe rând</span>
                        </>
                      )}
                      {t.signatureLevel === "advanced" && <Badge tone="pillar">OTP</Badge>}
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {t.roles.slice(0, 4).map((r) => (
                        <span key={r.key} className="rounded-[4px] border border-line px-1.5 py-px text-2xs text-muted">
                          {r.label}
                        </span>
                      ))}
                      {t.tags.map((tag) => (
                        <span key={tag} className="rounded-[4px] bg-hover px-1.5 py-px text-2xs text-muted">
                          {tag}
                        </span>
                      ))}
                    </div>
                    <div className="mt-auto flex items-center justify-between gap-3 border-t border-line pt-3">
                      <span className="text-xs text-faint">
                        {u?.count ? (
                          <>
                            {plural(u.count, "trimitere", "trimiteri")} · ultima <RelativeTime date={u.lastUsedAt!} />
                          </>
                        ) : (
                          <>Nefolosit încă · editat <RelativeTime date={t.updatedAt} /></>
                        )}
                      </span>
                      {!t.archivedAt && (
                        <Button size="sm" variant={t.fieldCount ? "primary" : "default"} href={`/app/templates/${t.id}/use`}>
                          Folosește
                        </Button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}

      <ConfirmDialog
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        onConfirm={async () => {
          if (!deleting) return;
          const res = await api<{ deleted: boolean; archived: boolean }>(`/api/v1/templates/${deleting.id}`, { method: "DELETE" });
          if (res.archived) toast.show({ tone: "info", title: "Șablonul a fost arhivat", description: "E folosit într-o trimitere în masă, așa că îl păstrăm arhivat." });
          else toast.success("Șablon șters");
          setVersion((v) => v + 1);
          if (!deleting.archivedAt) setCount((c) => c - 1);
        }}
        title={`Ștergi „${deleting?.name ?? ""}”?`}
        description="Șablonul, documentele și câmpurile lui se șterg definitiv. Documentele deja trimise din el rămân neatinse."
        confirmLabel="Șterge șablonul"
        tone="danger"
      />
    </div>
  );
}
