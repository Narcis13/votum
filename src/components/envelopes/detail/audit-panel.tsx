"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Badge, Button, Message, Skeleton, cx } from "@/components/ui";
import { formatDateTime, formatTime, plural } from "@/lib/client/format";
import { CHANNEL_LABEL } from "../labels";
import type { AuditEvent, AuditResponse, EnvelopeDetail, OutboxMessage } from "../types";

type Group = { key: string; first: AuditEvent; last: AuditEvent; items: AuditEvent[] };

const GROUP_WINDOW_MS = 30 * 60_000;

/** Evenimente identice consecutive (ex. salvările automate ale ciornei) apar ca un singur rând. */
function groupEvents(events: AuditEvent[]): Group[] {
  const out: Group[] = [];
  for (const e of events) {
    const prev = out[out.length - 1];
    if (
      prev &&
      prev.last.event === e.event &&
      prev.last.signerId === e.signerId &&
      e.event === "envelope.updated" &&
      Date.parse(e.createdAt ?? "") - Date.parse(prev.last.createdAt ?? "") < GROUP_WINDOW_MS
    ) {
      prev.items.push(e);
      prev.last = e;
      continue;
    }
    out.push({ key: e.id, first: e, last: e, items: [e] });
  }
  return out;
}

function tone(event: string): "ok" | "danger" | "accent" | undefined {
  if (event.endsWith(".signed") || event === "envelope.completed" || event === "envelope.sealed") return "ok";
  if (event.endsWith(".declined") || event === "envelope.voided" || event === "envelope.expired") return "danger";
  if (event.endsWith(".viewed") || event.startsWith("signer.otp")) return "accent";
  return undefined;
}

export function AuditPanel({
  detail,
  audit,
  error,
  onRetry,
}: {
  detail: EnvelopeDetail;
  audit: AuditResponse | null;
  error: string | null;
  onRetry: () => void;
}) {
  const [open, setOpen] = useState<Set<string>>(() => new Set());
  const [all, setAll] = useState(false);
  const names = useMemo(() => new Map(detail.signers.map((s) => [s.id, s.name])), [detail.signers]);
  const groups = useMemo(() => (audit ? groupEvents(audit.events).reverse() : []), [audit]);
  const shown = all ? groups : groups.slice(0, 12);

  return (
    <section className="card overflow-hidden" aria-labelledby="audit-h">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-line px-4 py-3">
        <h2 id="audit-h" className="text-md font-semibold">
          Istoric
        </h2>
        {audit &&
          (audit.chain.ok ? (
            <span className="flex items-center gap-1.5 text-xs text-ok" title="Fiecare eveniment conține amprenta celui dinainte; o modificare ar rupe lanțul.">
              <span aria-hidden>✓</span> Lanț intact · <span className="num">{plural(audit.chain.count, "eveniment", "evenimente")}</span>
            </span>
          ) : (
            <span className="flex items-center gap-1.5 text-xs font-semibold text-danger">
              <span aria-hidden>⚠</span> Lanț rupt la evenimentul {audit.chain.brokenAt ?? "?"}
            </span>
          ))}
      </div>
      {error ? (
        <div className="p-4">
          <Message
            tone="error"
            title="Istoricul nu s-a putut încărca"
            action={
              <Button size="sm" onClick={onRetry}>
                Reîncearcă
              </Button>
            }
          >
            {error}
          </Message>
        </div>
      ) : !audit ? (
        <div className="flex flex-col gap-3 p-4" aria-busy="true">
          {Array.from({ length: 5 }, (_, i) => (
            <Skeleton key={i} width={`${70 - i * 8}%`} height={10} />
          ))}
        </div>
      ) : (
        <>
          {!audit.chain.ok && (
            <div className="border-b border-line p-4">
              <Message tone="error" title="Integritatea istoricului nu poate fi confirmată">
                Un eveniment nu se potrivește cu amprenta celui dinainte. Contactează suportul și nu te baza pe acest istoric până la clarificare.
              </Message>
            </div>
          )}
          <ol>
            {shown.map((g) => {
              const e = g.last;
              const expanded = open.has(g.key);
              const t = tone(e.event);
              const who = e.signerId ? names.get(e.signerId) : null;
              return (
                <li key={g.key} className="border-b border-line last:border-0">
                  <button
                    type="button"
                    aria-expanded={expanded}
                    onClick={() =>
                      setOpen((s) => {
                        const n = new Set(s);
                        if (n.has(g.key)) n.delete(g.key);
                        else n.add(g.key);
                        return n;
                      })
                    }
                    className="grid w-full cursor-pointer grid-cols-[12px_minmax(0,1fr)_auto] items-baseline gap-x-2.5 px-4 py-2.5 text-left transition-colors duration-[120ms] hover:bg-hover"
                  >
                    <span
                      aria-hidden
                      className={cx(
                        "relative top-[-1px] h-1.5 w-1.5 rounded-full",
                        t === "ok" ? "bg-ok" : t === "danger" ? "bg-danger" : t === "accent" ? "bg-accent" : "bg-line-strong",
                      )}
                    />
                    <span className="min-w-0">
                      <span className="text-sm font-semibold">{e.label}</span>
                      {g.items.length > 1 && <span className="num ml-1.5 text-xs text-muted">×{g.items.length}</span>}
                      {who && <span className="ml-1.5 text-sm text-muted">· {who}</span>}
                      {e.detail && !expanded && <span className="block truncate text-xs text-muted">{e.detail}</span>}
                    </span>
                    <span className="num whitespace-nowrap text-xs text-faint">
                      {g.items.length > 1 ? `${formatTime(g.first.createdAt ?? 0)}–${formatTime(e.createdAt ?? 0)}` : formatDateTime(e.createdAt ?? 0)}
                      <span aria-hidden className="ml-1.5 inline-block w-2 text-muted">
                        {expanded ? "▾" : "▸"}
                      </span>
                    </span>
                  </button>
                  {expanded && (
                    <dl className="grid grid-cols-[96px_minmax(0,1fr)] gap-x-3 gap-y-1 px-4 pb-3 pl-[38px] text-xs">
                      {e.detail && (
                        <>
                          <dt className="text-muted">Detalii</dt>
                          <dd className="whitespace-pre-wrap break-words">{e.detail}</dd>
                        </>
                      )}
                      <dt className="text-muted">Data</dt>
                      <dd className="num">{formatDateTime(e.createdAt ?? 0)}</dd>
                      {e.ipAddress && (
                        <>
                          <dt className="text-muted">IP</dt>
                          <dd className="mono">{e.ipAddress}</dd>
                        </>
                      )}
                      {e.userAgent && (
                        <>
                          <dt className="text-muted">Dispozitiv</dt>
                          <dd className="break-words text-muted">{e.userAgent}</dd>
                        </>
                      )}
                      <dt className="text-muted">Amprentă</dt>
                      <dd className="mono break-all text-muted">{e.hash}</dd>
                      {e.prevHash && (
                        <>
                          <dt className="text-muted">Anterioară</dt>
                          <dd className="mono break-all text-faint">{e.prevHash}</dd>
                        </>
                      )}
                      {g.items.length > 1 && (
                        <>
                          <dt className="text-muted">Grupate</dt>
                          <dd className="text-muted">{plural(g.items.length, "eveniment identic", "evenimente identice")}, afișat ultimul</dd>
                        </>
                      )}
                    </dl>
                  )}
                </li>
              );
            })}
          </ol>
          {groups.length > shown.length && (
            <div className="border-t border-line px-4 py-2.5">
              <Button size="sm" variant="ghost" onClick={() => setAll(true)}>
                Arată tot istoricul ({groups.length - shown.length} mai vechi)
              </Button>
            </div>
          )}
        </>
      )}
    </section>
  );
}

const MSG_STATUS: Record<string, { label: string; tone: "ok" | "warn" | "danger" | "neutral" }> = {
  sent: { label: "trimis", tone: "ok" },
  delivered: { label: "livrat", tone: "ok" },
  logged: { label: "doar în outbox", tone: "warn" },
  failed: { label: "eșuat", tone: "danger" },
};

const KIND_LABEL: Record<string, string> = {
  invite: "Invitație",
  reminder: "Reamintire",
  otp: "Cod OTP",
  completed: "Document final",
  declined: "Refuz",
  voided: "Anulare",
  cc: "Copie",
};

export function MessagesPanel({ messages, error, onRetry }: { messages: OutboxMessage[] | null; error: string | null; onRetry: () => void }) {
  return (
    <section className="card overflow-hidden" aria-labelledby="msgs-h">
      <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
        <h2 id="msgs-h" className="text-md font-semibold">
          Mesaje
        </h2>
        <Link href="/app/outbox" className="text-xs text-muted hover:text-text">
          Toate mesajele →
        </Link>
      </div>
      {error ? (
        <div className="p-4">
          <Message
            tone="error"
            action={
              <Button size="sm" onClick={onRetry}>
                Reîncearcă
              </Button>
            }
          >
            {error}
          </Message>
        </div>
      ) : !messages ? (
        <div className="flex flex-col gap-2.5 p-4" aria-busy="true">
          <Skeleton width="80%" height={10} />
          <Skeleton width="60%" height={10} />
        </div>
      ) : messages.length === 0 ? (
        <p className="px-4 py-4 text-sm text-muted">Niciun mesaj trimis pentru acest document.</p>
      ) : (
        <ul className="divide-y divide-line">
          {messages.slice(0, 8).map((m) => {
            const st = MSG_STATUS[m.status] ?? { label: m.status, tone: "neutral" as const };
            return (
              <li key={m.id} className="flex flex-col gap-0.5 px-4 py-2.5">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold">{KIND_LABEL[m.kind] ?? m.kind}</span>
                  <span className="text-xs text-muted">{CHANNEL_LABEL[m.channel as keyof typeof CHANNEL_LABEL] ?? m.channel}</span>
                  <Badge tone={st.tone} className="ml-auto">
                    {st.label}
                  </Badge>
                </div>
                <div className="flex items-baseline justify-between gap-3 text-xs">
                  <span className="min-w-0 truncate text-muted">{m.recipient}</span>
                  <span className="num flex-none text-faint">{formatDateTime(m.createdAt)}</span>
                </div>
                {m.error && <p className="text-xs text-danger">{m.error}</p>}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
