"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import {
  Badge,
  Button,
  CopyButton,
  Drawer,
  EmptyState,
  Message,
  SearchInput,
  Select,
  Table,
  TableContainer,
  Td,
  Th,
  Tooltip,
  cx,
} from "@/components/ui";
import { CHANNEL_LABEL, MESSAGE_KIND, MESSAGE_STATUS } from "@/components/account/labels";
import { LoadError, RowsSkeleton } from "@/components/account/shared";
import { useResource } from "@/components/account/use-resource";
import { api } from "@/lib/client/api";
import { formatDateTime, formatRelative, formatTime, plural } from "@/lib/client/format";

export type OutboxMessage = {
  id: string;
  channel: "email" | "sms" | "whatsapp" | string;
  kind: string;
  recipient: string;
  subject: string | null;
  body: string;
  status: "sent" | "logged" | "failed" | string;
  provider: string | null;
  error: string | null;
  envelopeId: string | null;
  signerId: string | null;
  createdAt: string;
};

type Page = { data: OutboxMessage[]; nextBefore: string | null };

export type OutboxFilters = { channel: string; kind: string; recipient: string; envelopeId: string };

export type SystemInfo = {
  channels: { email: boolean; sms: boolean; whatsapp: boolean };
  environment: string;
};

const PAGE = 30;

function query(f: OutboxFilters, before?: string | null) {
  const q = new URLSearchParams();
  if (f.channel) q.set("channel", f.channel);
  if (f.kind) q.set("kind", f.kind);
  if (f.recipient) q.set("recipient", f.recipient.trim().toLowerCase());
  if (f.envelopeId) q.set("envelopeId", f.envelopeId);
  if (before) q.set("before", before);
  q.set("limit", String(PAGE));
  return q.toString();
}

/** Text simplu din HTML-ul unui email, pentru previzualizare în listă. */
function plainPreview(m: OutboxMessage) {
  if (m.channel !== "email") return m.body;
  const noHead = m.body.replace(/<head[\s\S]*?<\/head>/i, "").replace(/<(style|script)[\s\S]*?<\/\1>/gi, "");
  return noHead
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

/** Linkurile din mesaj (href-uri pentru email, URL-uri din text pentru SMS). */
export function extractLinks(m: OutboxMessage): { url: string; label: string }[] {
  const out = new Map<string, string>();
  if (m.channel === "email") {
    const re = /<a\b[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
    let x: RegExpExecArray | null;
    while ((x = re.exec(m.body))) {
      const url = x[1].replace(/&amp;/g, "&");
      if (!/^https?:\/\//i.test(url)) continue;
      const label = x[2].replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
      if (!out.has(url)) out.set(url, label);
    }
  } else {
    for (const u of m.body.match(/https?:\/\/[^\s"<>]+/g) ?? []) if (!out.has(u)) out.set(u, "");
  }
  return [...out].map(([url, label]) => ({ url, label }));
}

function otpCode(m: OutboxMessage) {
  if (m.kind !== "otp") return null;
  return plainPreview(m).match(/\b(\d{6})\b/)?.[1] ?? null;
}

function shortUrl(u: string) {
  try {
    const url = new URL(u);
    const path = url.pathname.length > 34 ? `${url.pathname.slice(0, 33)}…` : url.pathname;
    return `${url.host}${path}`;
  } catch {
    return u;
  }
}

export function OutboxView({ initial, system }: { initial: OutboxFilters; system: SystemInfo }) {
  const router = useRouter();
  const pathname = usePathname();
  const [filters, setFiltersState] = useState<OutboxFilters>(initial);
  const url = `/api/account/messages?${query(filters)}`;
  const res = useResource<Page>(url);
  // paginile următoare, legate de filtrele pentru care au fost încărcate
  const [extra, setExtra] = useState<{ url: string; items: OutboxMessage[]; next: string | null } | null>(null);
  const [more, setMore] = useState(false);
  const [moreError, setMoreError] = useState<unknown>(null);
  const [open, setOpen] = useState<OutboxMessage | null>(null);

  const ownExtra = extra?.url === url ? extra : null;
  const items = res.data ? [...res.data.data, ...(ownExtra?.items ?? [])] : null;
  const next = ownExtra ? ownExtra.next : (res.data?.nextBefore ?? null);
  const loading = res.loading || res.refreshing;
  const error = res.error ?? moreError;

  function setFilters(update: OutboxFilters | ((f: OutboxFilters) => OutboxFilters)) {
    const f = typeof update === "function" ? update(filters) : update;
    setFiltersState(f);
    setMoreError(null);
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(f)) if (v) q.set(k, v);
    const s = q.toString();
    router.replace(s ? `${pathname}?${s}` : pathname, { scroll: false });
  }

  async function loadMore() {
    if (!next) return;
    setMore(true);
    setMoreError(null);
    try {
      const page = await api<Page>(`/api/account/messages?${query(filters, next)}`);
      setExtra({ url, items: [...(ownExtra?.items ?? []), ...page.data], next: page.nextBefore });
    } catch (e) {
      setMoreError(e);
    } finally {
      setMore(false);
    }
  }

  const unconfigured = useMemo(() => {
    const c = system.channels;
    const out: string[] = [];
    if (!c.email) out.push("email");
    if (!c.sms) out.push("SMS");
    if (!c.whatsapp) out.push("WhatsApp");
    return out;
  }, [system]);

  const filtered = Boolean(filters.channel || filters.kind || filters.recipient || filters.envelopeId);
  const set = (patch: Partial<OutboxFilters>) => setFilters((f) => ({ ...f, ...patch }));

  return (
    <div className="flex flex-col gap-5">
      {unconfigured.length > 0 && (
        <Message
          tone={system.environment === "production" && !system.channels.email ? "warn" : "info"}
          title={
            unconfigured.length === 3
              ? "Niciun canal de livrare nu este configurat"
              : `Canale neconfigurate: ${unconfigured.join(", ")}`
          }
        >
          <p>
            Mesajele pe {unconfigured.join(", ")} nu pleacă nicăieri: sunt doar înregistrate aici, cu statusul „Înregistrat”. Poți deschide
            linkurile din ele direct din această pagină{system.environment !== "production" ? " — e inboxul tău de test" : ""}.
          </p>
          {system.environment !== "production" ? (
            <p className="mt-1.5 text-muted">
              Pentru livrare reală setează{" "}
              {!system.channels.email && (
                <>
                  <code>SMTP_URL</code> (și <code>MAIL_FROM</code>) pentru email
                </>
              )}
              {!system.channels.email && (!system.channels.sms || !system.channels.whatsapp) && "; "}
              {(!system.channels.sms || !system.channels.whatsapp) && (
                <>
                  <code>TWILIO_ACCOUNT_SID</code>, <code>TWILIO_AUTH_TOKEN</code> și{" "}
                  <code>TWILIO_SMS_FROM</code> / <code>TWILIO_WHATSAPP_FROM</code> sau{" "}
                  <code>SMS_GATEWAY_URL</code> pentru SMS
                </>
              )}
              .
            </p>
          ) : (
            <p className="mt-1.5 text-muted">Cere administratorului serverului să configureze furnizorii de email și SMS.</p>
          )}
        </Message>
      )}

      <TableContainer
        title="Mesaje"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Select
              aria-label="Canal"
              size="sm"
              value={filters.channel}
              onChange={(e) => set({ channel: e.target.value })}
              className="w-[132px]"
              data-testid="filter-channel"
            >
              <option value="">Toate canalele</option>
              <option value="email">Email</option>
              <option value="sms">SMS</option>
              <option value="whatsapp">WhatsApp</option>
            </Select>
            <Select aria-label="Tip" size="sm" value={filters.kind} onChange={(e) => set({ kind: e.target.value })} className="w-[168px]" data-testid="filter-kind">
              <option value="">Toate tipurile</option>
              {Object.entries(MESSAGE_KIND).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </Select>
            <SearchInput
              defaultValue={filters.recipient}
              onSearch={(v) => set({ recipient: v.trim() })}
              placeholder="Destinatar exact"
              label="Destinatar"
              size="sm"
              className="w-full sm:w-[220px]"
            />
          </div>
        }
        footer={
          items && items.length > 0 ? (
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs text-muted">
                {plural(items.length, "mesaj afișat", "mesaje afișate")}
                {next ? "" : " · toate"}
                {moreError ? <span className="text-danger"> · nu am putut încărca mai multe, încearcă din nou</span> : null}
              </span>
              {next && (
                <Button size="sm" onClick={loadMore} loading={more} data-testid="outbox-more">
                  Încarcă mai multe
                </Button>
              )}
            </div>
          ) : undefined
        }
      >
        {filters.envelopeId && (
          <div className="flex items-center gap-2 border-b border-line px-4 py-2 text-sm">
            <span className="text-muted">Doar pentru plicul</span>
            <Link className="link num" href={`/app/envelopes/${filters.envelopeId}`}>
              {filters.envelopeId}
            </Link>
            <button type="button" className="link ml-auto text-xs" onClick={() => set({ envelopeId: "" })}>
              Toate plicurile
            </button>
          </div>
        )}
        {loading && !items ? (
          <RowsSkeleton rows={8} />
        ) : error && !items ? (
          <div className="p-4">
            <LoadError error={error} onRetry={res.reload} what="mesajele" />
          </div>
        ) : items && items.length === 0 ? (
          <EmptyState
            variant="plain"
            title={filtered ? "Niciun mesaj pentru filtrele alese" : "Niciun mesaj trimis încă"}
            description={
              filtered
                ? "Schimbă filtrele sau caută după adresa exactă a destinatarului."
                : "Aici apar invitațiile, remindere-le, codurile OTP și notificările trimise de organizație."
            }
            action={
              filtered ? (
                <Button size="sm" onClick={() => setFilters({ channel: "", kind: "", recipient: "", envelopeId: "" })}>
                  Șterge filtrele
                </Button>
              ) : (
                <Button size="sm" variant="primary" href="/app/new">
                  Trimite un document
                </Button>
              )
            }
          />
        ) : items ? (
          <div className={cx("transition-opacity duration-[120ms]", loading && "opacity-60")} aria-busy={loading}>
            <Table stack className="max-sm:!block md:min-w-[860px]" data-testid="outbox-table">
              <thead>
                <tr>
                  <Th className="w-[132px]">Când</Th>
                  <Th className="w-[96px]">Canal</Th>
                  <Th>Destinatar · mesaj</Th>
                  <Th className="w-[112px]">Status</Th>
                  <Th className="w-[80px]" align="right">
                    <span className="sr-only">Acțiuni</span>
                  </Th>
                </tr>
              </thead>
              <tbody>
                {items.map((m) => (
                  <MessageRow key={m.id} m={m} onOpen={() => setOpen(m)} />
                ))}
              </tbody>
            </Table>
          </div>
        ) : null}
      </TableContainer>

      <MessageDrawer message={open} onClose={() => setOpen(null)} />
    </div>
  );
}

function StatusCell({ m }: { m: OutboxMessage }) {
  const st = MESSAGE_STATUS[m.status as keyof typeof MESSAGE_STATUS] ?? { label: m.status, tone: "neutral" as const, description: "" };
  const tip = m.status === "failed" && m.error ? m.error : st.description;
  return (
    <Tooltip content={tip}>
      <span tabIndex={0} className="inline-flex rounded outline-none focus-visible:ring-1 focus-visible:ring-accent" data-testid="message-status">
        <Badge tone={st.tone}>{st.label}</Badge>
      </span>
    </Tooltip>
  );
}

function MessageRow({ m, onOpen }: { m: OutboxMessage; onOpen: () => void }) {
  const preview = plainPreview(m);
  const code = otpCode(m);
  return (
    <tr className="cursor-pointer hover:bg-hover/50 max-sm:!flex max-sm:flex-col" onClick={onOpen} data-testid="message-row" data-kind={m.kind} data-recipient={m.recipient}>
      <Td label="Când" muted>
        <span className="num" title={formatDateTime(m.createdAt, { seconds: true })}>
          {formatRelative(m.createdAt)}
        </span>
      </Td>
      <Td label="Canal">
        <Badge>{CHANNEL_LABEL[m.channel as keyof typeof CHANNEL_LABEL] ?? m.channel}</Badge>
      </Td>
      <Td label="Mesaj" primary className="min-w-0 max-sm:order-first">
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-2">
          <span className="font-medium">{m.recipient}</span>
          <span className="text-xs text-muted">{MESSAGE_KIND[m.kind as keyof typeof MESSAGE_KIND] ?? m.kind}</span>
          {code && (
            <span className="num rounded border border-line px-1.5 text-xs font-semibold tracking-[0.12em]" aria-label={`Cod ${code}`}>
              {code}
            </span>
          )}
        </div>
        <div className="mt-0.5 max-w-[560px] truncate text-sm text-muted">
          {m.subject ? <span className="text-text/90">{m.subject}</span> : null}
          {m.subject ? " · " : null}
          {preview.slice(0, 200)}
        </div>
      </Td>
      <Td label="Status">
        <StatusCell m={m} />
      </Td>
      <Td align="right" className="max-sm:hidden" onClick={(e) => e.stopPropagation()}>
        <Button size="sm" variant="ghost" onClick={onOpen} aria-label={`Deschide mesajul către ${m.recipient}`}>
          Deschide
        </Button>
      </Td>
    </tr>
  );
}

function EmailFrame({ html, title }: { html: string; title: string }) {
  const ref = useRef<HTMLIFrameElement>(null);
  const [height, setHeight] = useState(480);
  // linkurile se deschid în tab nou; fără scripturi în iframe
  const doc = useMemo(() => {
    const base = '<base target="_blank">';
    return /<head[^>]*>/i.test(html) ? html.replace(/<head([^>]*)>/i, `<head$1>${base}`) : base + html;
  }, [html]);
  return (
    <iframe
      ref={ref}
      title={title}
      sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"
      srcDoc={doc}
      referrerPolicy="no-referrer"
      className="block w-full rounded-lg border border-line bg-bg"
      style={{ height }}
      onLoad={() => {
        const d = ref.current?.contentDocument;
        if (d) setHeight(Math.min(2400, Math.max(240, d.documentElement.scrollHeight + 2)));
      }}
      data-testid="email-frame"
    />
  );
}

function MessageDrawer({ message: m, onClose }: { message: OutboxMessage | null; onClose: () => void }) {
  const [last, setLast] = useState<OutboxMessage | null>(m);
  if (m && m !== last) setLast(m);
  const shown = m ?? last;
  const links = shown ? extractLinks(shown) : [];
  const code = shown ? otpCode(shown) : null;
  return (
    <Drawer
      open={Boolean(m)}
      onClose={onClose}
      title={shown ? (shown.subject ?? `${CHANNEL_LABEL[shown.channel as keyof typeof CHANNEL_LABEL] ?? shown.channel} către ${shown.recipient}`) : ""}
      description={
        shown
          ? `${MESSAGE_KIND[shown.kind as keyof typeof MESSAGE_KIND] ?? shown.kind} · ${formatDateTime(shown.createdAt)}`
          : undefined
      }
      width={680}
    >
      {shown && (
        <div className="flex flex-col gap-5" data-testid="message-drawer">
          <dl className="grid grid-cols-[96px_1fr] gap-x-4 gap-y-2 text-sm">
            <dt className="text-muted">Către</dt>
            <dd className="flex min-w-0 items-center gap-2">
              <span className="truncate">{shown.recipient}</span>
              <CopyButton value={shown.recipient} size="sm" variant="ghost" label="Copiază" />
            </dd>
            <dt className="text-muted">Canal</dt>
            <dd>
              {CHANNEL_LABEL[shown.channel as keyof typeof CHANNEL_LABEL] ?? shown.channel}
              {shown.provider ? <span className="text-muted"> · prin {shown.provider}</span> : null}
            </dd>
            <dt className="text-muted">Status</dt>
            <dd className="flex flex-wrap items-center gap-2">
              <StatusCell m={shown} />
              <span className="text-muted">{formatTime(shown.createdAt)}</span>
            </dd>
            {shown.envelopeId && (
              <>
                <dt className="text-muted">Plic</dt>
                <dd>
                  <Link className="link" href={`/app/envelopes/${shown.envelopeId}`} onClick={onClose}>
                    Deschide plicul →
                  </Link>
                </dd>
              </>
            )}
          </dl>

          {shown.status === "failed" && shown.error && (
            <Message tone="error" title="Livrarea a eșuat">
              {shown.error}
            </Message>
          )}

          {code && (
            <div className="flex items-center justify-between gap-3 rounded-lg border border-line px-4 py-3">
              <div>
                <div className="eyebrow">Cod de verificare</div>
                <div className="num mt-0.5 text-2xl font-bold tracking-[0.2em]" data-testid="otp-code">
                  {code}
                </div>
              </div>
              <CopyButton value={code} label="Copiază codul" />
            </div>
          )}

          {links.length > 0 && (
            <section aria-label="Linkuri din mesaj">
              <div className="eyebrow mb-2">{plural(links.length, "Link", "Linkuri", { withCount: false })} din mesaj</div>
              <ul className="flex flex-col divide-y divide-line rounded-lg border border-line" data-testid="message-links">
                {links.map((l) => (
                  <li key={l.url} className="flex items-center gap-3 px-3 py-2">
                    <div className="min-w-0 flex-1">
                      {l.label && <div className="truncate text-sm">{l.label}</div>}
                      <div className="truncate font-mono text-xs text-muted" title={l.url}>
                        {shortUrl(l.url)}
                      </div>
                    </div>
                    <CopyButton value={l.url} size="sm" variant="ghost" label="Copiază" />
                    <Button size="sm" href={l.url} target="_blank" rel="noopener noreferrer" data-testid="message-link" data-url={l.url}>
                      Deschide ↗
                    </Button>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section aria-label="Conținutul mesajului">
            <div className="eyebrow mb-2">Conținut</div>
            {shown.channel === "email" ? (
              <EmailFrame key={shown.id} html={shown.body} title={`Email: ${shown.subject ?? shown.recipient}`} />
            ) : (
              <div className="max-w-[420px] whitespace-pre-wrap break-words rounded-lg border border-line bg-bg px-4 py-3 text-md leading-relaxed" data-testid="sms-body">
                {shown.body}
              </div>
            )}
          </section>
        </div>
      )}
    </Drawer>
  );
}
