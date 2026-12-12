"use client";

import { useState } from "react";
import { Badge, Button, ConfirmDialog, RelativeTime, useToast } from "@/components/ui";
import { api, errorMessage } from "@/lib/client/api";
import { formatDate, plural } from "@/lib/client/format";
import { describeUserAgent } from "./labels";
import { LoadError, RowsSkeleton } from "./shared";
import type { Resource } from "./use-resource";

export type SessionRow = {
  id: string;
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: string;
  expiresAt: string;
  current: boolean;
};

function ip(v: string | null) {
  if (!v) return "IP necunoscut";
  if (v === "::1" || v === "127.0.0.1" || v === "::ffff:127.0.0.1") return "localhost";
  return v.replace(/^::ffff:/, "");
}

export function SessionsCard({ resource }: { resource: Resource<{ data: SessionRow[] }> }) {
  const toast = useToast();
  const [confirmAll, setConfirmAll] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const sessions = resource.data?.data ?? [];
  const others = sessions.filter((s) => !s.current);
  const [expanded, setExpanded] = useState(false);
  // sesiunea curentă prima, apoi cele mai recente; lista lungă se restrânge
  const ordered = [...sessions.filter((s) => s.current), ...others];
  const LIMIT = 5;
  const shown = expanded ? ordered : ordered.slice(0, LIMIT);

  async function revoke(s: SessionRow) {
    setBusyId(s.id);
    try {
      await api(`/api/account/sessions/${encodeURIComponent(s.id)}`, { method: "DELETE" });
      resource.mutate((prev) => (prev ? { data: prev.data.filter((x) => x.id !== s.id) } : prev));
      toast.success("Sesiune închisă", describeUserAgent(s.userAgent).label);
    } catch (e) {
      toast.error("Nu am putut închide sesiunea", errorMessage(e));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="card overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3">
        <span className="text-sm text-muted">
          {resource.loading ? "Se încarcă…" : plural(sessions.length, "sesiune activă", "sesiuni active")}
        </span>
        <Button size="sm" onClick={() => setConfirmAll(true)} disabled={others.length === 0}>
          Închide celelalte sesiuni
        </Button>
      </div>
      {resource.loading ? (
        <RowsSkeleton rows={2} />
      ) : resource.error ? (
        <div className="p-4">
          <LoadError error={resource.error} onRetry={resource.reload} what="sesiunile" />
        </div>
      ) : (
        <ul className="divide-y divide-line" data-testid="sessions">
          {shown.map((s) => {
            const ua = describeUserAgent(s.userAgent);
            return (
              <li key={s.id} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold">{ua.label}</span>
                    {s.current && <Badge tone="accent">Această sesiune</Badge>}
                  </div>
                  <div className="mt-0.5 flex flex-wrap gap-x-1.5 text-xs text-muted">
                    <span className="num">{ip(s.ipAddress)}</span>
                    <span aria-hidden>·</span>
                    <span>
                      autentificat <RelativeTime date={s.createdAt} />
                    </span>
                    <span aria-hidden>·</span>
                    <span>expiră {formatDate(s.expiresAt, { withYear: false })}</span>
                  </div>
                </div>
                {!s.current && (
                  <Button size="sm" variant="ghost" className="self-start sm:self-auto" loading={busyId === s.id} onClick={() => revoke(s)}>
                    Închide
                  </Button>
                )}
              </li>
            );
          })}
          {ordered.length > LIMIT && (
            <li className="px-4 py-2.5">
              <button type="button" className="link text-sm" onClick={() => setExpanded((v) => !v)} aria-expanded={expanded}>
                {expanded ? "Arată mai puține" : `Arată toate cele ${plural(ordered.length, "sesiune", "sesiuni")}`}
              </button>
            </li>
          )}
        </ul>
      )}
      <ConfirmDialog
        open={confirmAll}
        onClose={() => setConfirmAll(false)}
        title="Închizi celelalte sesiuni?"
        description={`Te deconectăm de pe ${plural(others.length, "alt dispozitiv", "alte dispozitive")}. Rămâi autentificat doar aici.`}
        confirmLabel="Închide sesiunile"
        onConfirm={async () => {
          const res = await api<{ revoked: number }>("/api/account/sessions", { method: "DELETE" });
          resource.mutate((prev) => (prev ? { data: prev.data.filter((x) => x.current) } : prev));
          toast.success(plural(res.revoked, "sesiune închisă", "sesiuni închise"));
        }}
      />
    </div>
  );
}
