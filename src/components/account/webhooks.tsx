"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  Badge,
  Button,
  Checkbox,
  CodeBlock,
  ConfirmDialog,
  Drawer,
  Dropdown,
  EmptyState,
  Field,
  Message,
  Modal,
  RelativeTime,
  SegmentedControl,
  Skeleton,
  Switch,
  useToast,
} from "@/components/ui";
import { api, errorMessage } from "@/lib/client/api";
import { formatDateTime, plural } from "@/lib/client/format";
import { RevealModal } from "./api-keys";
import { DELIVERY_STATUS, WEBHOOK_EVENT_LABEL } from "./labels";
import { LoadError, RowMenuButton, RowsSkeleton } from "./shared";
import { useResource } from "./use-resource";

export type Delivery = {
  id: string;
  webhookId: string;
  event: string;
  status: "pending" | "delivered" | "failed";
  responseCode: number | null;
  error: string | null;
  attempts: number;
  nextAttemptAt: string | null;
  createdAt: string;
  payload?: unknown;
};

export type Webhook = {
  id: string;
  url: string;
  events: string[];
  active: boolean;
  createdAt: string;
  lastDelivery: Delivery | null;
};

type WebhooksResponse = { data: Webhook[]; availableEvents: string[]; webhooksEnabled: boolean };

const MAX_WEBHOOKS = 10;

export function DeliveryBadge({ d }: { d: Pick<Delivery, "status"> }) {
  const meta = DELIVERY_STATUS[d.status] ?? { label: d.status, tone: "neutral" as const };
  return <Badge tone={meta.tone}>{meta.label}</Badge>;
}

function deliveryResult(d: Delivery) {
  if (d.responseCode) return `HTTP ${d.responseCode}`;
  return d.error ?? "fără răspuns";
}

export function WebhooksSection() {
  const toast = useToast();
  const hooks = useResource<WebhooksResponse>("/api/account/webhooks");
  const [editing, setEditing] = useState<Webhook | "new" | null>(null);
  const [secret, setSecret] = useState<{ value: string; url: string; rotated: boolean } | null>(null);
  const [rotating, setRotating] = useState<Webhook | null>(null);
  const [deleting, setDeleting] = useState<Webhook | null>(null);
  const [drawer, setDrawer] = useState<Webhook | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const list = hooks.data?.data ?? [];
  const events = hooks.data?.availableEvents ?? Object.keys(WEBHOOK_EVENT_LABEL).filter((e) => e !== "ping");

  async function toggle(h: Webhook, active: boolean) {
    hooks.mutate((prev) => (prev ? { ...prev, data: prev.data.map((x) => (x.id === h.id ? { ...x, active } : x)) } : prev));
    try {
      await api(`/api/account/webhooks/${encodeURIComponent(h.id)}`, { method: "PATCH", json: { active } });
      toast.success(active ? "Webhook activat" : "Webhook oprit", active ? "Primește din nou evenimentele." : "Nu mai trimitem evenimente către acest URL.");
    } catch (e) {
      hooks.mutate((prev) => (prev ? { ...prev, data: prev.data.map((x) => (x.id === h.id ? { ...x, active: !active } : x)) } : prev));
      toast.error("Nu am putut salva", errorMessage(e));
    }
  }

  async function test(h: Webhook) {
    setBusy(h.id);
    try {
      const d = await api<Delivery>(`/api/account/webhooks/${encodeURIComponent(h.id)}/test`, { method: "POST" });
      if (d.status === "delivered") toast.success("Livrare de test reușită", `${deliveryResult(d)} de la ${hostOf(h.url)}`);
      else toast.error("Livrarea de test a eșuat", deliveryResult(d));
      await hooks.reload();
    } catch (e) {
      toast.error("Nu am putut trimite testul", errorMessage(e));
    } finally {
      setBusy(null);
    }
  }

  return (
    <section aria-labelledby="webhooks-title" className="card min-w-0 overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-line px-4 py-3">
        <div>
          <h2 id="webhooks-title" className="text-md font-semibold">
            Webhook-uri
          </h2>
          <p className="text-xs text-muted">Primești un POST semnat la fiecare schimbare de status a unui plic.</p>
        </div>
        <Button size="sm" variant="primary" onClick={() => setEditing("new")} disabled={list.length >= MAX_WEBHOOKS} data-testid="webhook-create-open">
          Webhook nou
        </Button>
      </div>

      {hooks.loading ? (
        <RowsSkeleton rows={2} />
      ) : hooks.error && !hooks.data ? (
        <div className="p-4">
          <LoadError error={hooks.error} onRetry={hooks.reload} what="webhook-urile" />
        </div>
      ) : list.length === 0 ? (
        <EmptyState
          variant="plain"
          title="Niciun webhook"
          description="Adaugă un URL public (http sau https) și alege evenimentele. Îți trimitem un secret cu care verifici semnătura fiecărei livrări."
          action={
            <Button variant="primary" onClick={() => setEditing("new")}>
              Adaugă un webhook
            </Button>
          }
        />
      ) : (
        <ul className="divide-y divide-line" data-testid="webhooks">
          {list.map((h) => {
            const all = h.events.includes("*");
            const last = h.lastDelivery;
            return (
              <li key={h.id} className="flex flex-col gap-2.5 px-4 py-3.5" data-testid="webhook-row">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="mono truncate text-[13px]" title={h.url}>
                      {h.url}
                    </div>
                    <div className="mt-1 text-xs text-muted">
                      {all ? "Toate evenimentele" : plural(h.events.length, "eveniment", "evenimente")}
                      {!all && <span className="text-faint"> · {h.events.map((e) => e.replace("envelope.", "")).join(", ")}</span>}
                    </div>
                  </div>
                  <Switch
                    checked={h.active}
                    onCheckedChange={(v) => toggle(h, v)}
                    label={<span className="text-sm text-muted">{h.active ? "Activ" : "Oprit"}</span>}
                    className="flex-none"
                  />
                </div>
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex min-h-[26px] flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted" data-testid="webhook-last">
                    {last ? (
                      <>
                        <span>Ultima livrare</span>
                        <DeliveryBadge d={last} />
                        <span className="mono">{last.event}</span>
                        <span aria-hidden>·</span>
                        <span className="num">{deliveryResult(last)}</span>
                        <span aria-hidden>·</span>
                        <RelativeTime date={last.createdAt} />
                      </>
                    ) : (
                      <span>Nicio livrare încă</span>
                    )}
                  </div>
                  <div className="flex flex-none items-center gap-1.5">
                    <Button size="sm" variant="ghost" onClick={() => setDrawer(h)}>
                      Livrări
                    </Button>
                    <Button size="sm" onClick={() => test(h)} loading={busy === h.id} disabled={!h.active} title={h.active ? undefined : "Activează webhook-ul ca să trimiți un test"}>
                      Trimite test
                    </Button>
                    <Dropdown
                      align="end"
                      minWidth={220}
                      label={`Acțiuni pentru ${h.url}`}
                      trigger={<RowMenuButton label={`Acțiuni pentru ${h.url}`} />}
                      items={[
                        { label: "Editează", onSelect: () => setEditing(h) },
                        { label: "Generează secret nou", description: "Cel vechi încetează imediat", onSelect: () => setRotating(h) },
                        { type: "separator" },
                        { label: "Șterge", tone: "danger", onSelect: () => setDeleting(h) },
                      ]}
                    />
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {list.length >= MAX_WEBHOOKS && (
        <p className="border-t border-line px-4 py-2.5 text-xs text-muted">Ai atins maximul de {MAX_WEBHOOKS} webhook-uri. Șterge unul ca să adaugi altul.</p>
      )}

      <WebhookModal
        key={editing === "new" ? "new" : editing?.id ?? "none"}
        open={editing !== null}
        webhook={editing === "new" ? null : editing}
        events={events}
        onClose={() => setEditing(null)}
        onSaved={async (res, created) => {
          setEditing(null);
          if (created && res.secret) setSecret({ value: res.secret, url: res.url, rotated: false });
          else toast.success("Webhook salvat");
          await hooks.reload();
        }}
      />

      <RevealModal
        open={Boolean(secret)}
        title={secret?.rotated ? "Secretul nou al webhook-ului" : "Secretul webhook-ului"}
        description={secret?.url}
        secret={secret?.value ?? ""}
        envVar="DEACORD_WEBHOOK_SECRET"
        note={
          secret?.rotated
            ? "Actualizează-l acum în serverul tău: livrările de acum înainte sunt semnate doar cu acest secret."
            : "Îl folosești ca să verifici antetul X-DeAcord-Signature. Păstrăm doar o copie criptată pe server."
        }
        onClose={() => setSecret(null)}
      />

      <ConfirmDialog
        open={Boolean(rotating)}
        onClose={() => setRotating(null)}
        tone="primary"
        title="Generezi un secret nou?"
        description="Secretul actual nu mai e acceptat din acest moment. Livrările următoare vor fi semnate cu cel nou — actualizează-l în serverul tău."
        confirmLabel="Generează"
        onConfirm={async () => {
          if (!rotating) return;
          const res = await api<Webhook & { secret: string }>(`/api/account/webhooks/${encodeURIComponent(rotating.id)}/rotate-secret`, { method: "POST" });
          setSecret({ value: res.secret, url: res.url, rotated: true });
        }}
      />

      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        title="Ștergi webhook-ul?"
        description={deleting ? `Nu mai trimitem evenimente către ${deleting.url}. Istoricul livrărilor se șterge și el.` : undefined}
        confirmLabel="Șterge"
        onConfirm={async () => {
          if (!deleting) return;
          await api(`/api/account/webhooks/${encodeURIComponent(deleting.id)}`, { method: "DELETE" });
          toast.success("Webhook șters");
          await hooks.reload();
        }}
      />

      <DeliveriesDrawer webhook={drawer} onClose={() => setDrawer(null)} onChanged={() => void hooks.reload()} />
    </section>
  );
}

function hostOf(url: string) {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
}

/* ---------------------------------------------------------- creare / editare */

function WebhookModal({
  open,
  webhook,
  events,
  onClose,
  onSaved,
}: {
  open: boolean;
  webhook: Webhook | null;
  events: string[];
  onClose: () => void;
  onSaved: (res: Webhook & { secret?: string }, created: boolean) => void;
}) {
  const [url, setUrl] = useState(webhook?.url ?? "");
  const [all, setAll] = useState(webhook ? webhook.events.includes("*") : true);
  const [selected, setSelected] = useState<string[]>(webhook && !webhook.events.includes("*") ? webhook.events : []);
  const [active, setActive] = useState(webhook?.active ?? true);
  const [error, setError] = useState<{ url?: string; events?: string; form?: string }>({});
  const [busy, setBusy] = useState(false);
  const urlRef = useRef<HTMLInputElement>(null);

  function close() {
    if (!busy) onClose();
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    const errs: typeof error = {};
    const u = url.trim();
    if (!/^https?:\/\/\S+$/i.test(u)) errs.url = "Adresa trebuie să înceapă cu https:// (sau http://).";
    if (!all && selected.length === 0) errs.events = "Alege cel puțin un eveniment sau „Toate evenimentele”.";
    setError(errs);
    if (errs.url || errs.events) return;
    setBusy(true);
    try {
      const body = { url: u, events: all ? ["*"] : selected, active };
      const res = webhook
        ? await api<Webhook>(`/api/account/webhooks/${encodeURIComponent(webhook.id)}`, { method: "PATCH", json: body })
        : await api<Webhook & { secret: string }>("/api/account/webhooks", { json: body });
      onSaved(res, !webhook);
    } catch (err) {
      const msg = errorMessage(err);
      if (/URL|adres|domeniu/i.test(msg)) setError({ url: msg });
      else setError({ form: msg });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={close}
      dismissible={!busy}
      size="lg"
      title={webhook ? "Editează webhook-ul" : "Webhook nou"}
      description={webhook ? undefined : "La salvare primești un secret, afișat o singură dată, cu care verifici semnătura."}
      initialFocusRef={urlRef}
      footer={
        <>
          <Button onClick={close} disabled={busy}>
            Anulează
          </Button>
          <Button type="submit" form="webhook-form" variant="primary" loading={busy}>
            {webhook ? "Salvează" : "Creează webhook-ul"}
          </Button>
        </>
      }
    >
      <form id="webhook-form" onSubmit={submit} noValidate className="flex flex-col gap-4">
        <Field
          ref={urlRef}
          label="URL"
          type="url"
          inputMode="url"
          placeholder="https://exemplu.ro/webhooks/deacord"
          value={url}
          error={error.url}
          hint="Trebuie să fie accesibil public. Răspunde cu 2xx în cel mult 10 secunde."
          controlClassName="mono text-[13px]"
          onChange={(e) => {
            setUrl(e.target.value);
            if (error.url) setError((x) => ({ ...x, url: undefined }));
          }}
        />
        <fieldset className="min-w-0">
          <legend className="mb-2 text-sm font-semibold text-muted">Evenimente</legend>
          <div className="rounded-lg border border-line">
            <div className="border-b border-line px-3 py-2.5">
              <Checkbox
                label="Toate evenimentele"
                description="Inclusiv cele pe care le vom adăuga în viitor."
                checked={all}
                onChange={(e) => {
                  setAll(e.target.checked);
                  if (error.events) setError((x) => ({ ...x, events: undefined }));
                }}
              />
            </div>
            <div className="grid gap-x-4 gap-y-2.5 px-3 py-3 sm:grid-cols-2">
              {events.map((ev) => (
                <Checkbox
                  key={ev}
                  disabled={all}
                  checked={all || selected.includes(ev)}
                  onChange={(e) => {
                    setSelected((s) => (e.target.checked ? [...s, ev] : s.filter((x) => x !== ev)));
                    if (error.events) setError((x) => ({ ...x, events: undefined }));
                  }}
                  label={<span className="mono text-[12px]">{ev}</span>}
                  description={WEBHOOK_EVENT_LABEL[ev]}
                />
              ))}
            </div>
          </div>
          {error.events && <p className="mt-1.5 text-xs text-danger">{error.events}</p>}
        </fieldset>
        <Switch layout="between" label="Activ" description="Oprit = nu trimitem nimic, dar păstrăm configurarea." checked={active} onCheckedChange={setActive} />
        {error.form && <Message tone="error">{error.form}</Message>}
      </form>
    </Modal>
  );
}

/* ----------------------------------------------------------------- livrări */

type Filter = "all" | "failed" | "pending" | "delivered";

function DeliveriesDrawer({ webhook, onClose, onChanged }: { webhook: Webhook | null; onClose: () => void; onChanged: () => void }) {
  const [filter, setFilter] = useState<Filter>("all");
  const url = webhook
    ? `/api/account/webhooks/${encodeURIComponent(webhook.id)}/deliveries?limit=50${filter === "all" ? "" : `&status=${filter}`}`
    : null;
  return (
    <Drawer
      open={Boolean(webhook)}
      onClose={() => {
        setFilter("all");
        onClose();
      }}
      width={620}
      title="Livrări"
      description={webhook ? <span className="mono">{webhook.url}</span> : undefined}
    >
      {webhook && url && <DeliveriesList key={url} url={url} webhookId={webhook.id} filter={filter} setFilter={setFilter} onChanged={onChanged} />}
    </Drawer>
  );
}

function DeliveriesList({
  url,
  webhookId,
  filter,
  setFilter,
  onChanged,
}: {
  url: string;
  webhookId: string;
  filter: Filter;
  setFilter: (f: Filter) => void;
  onChanged: () => void;
}) {
  const toast = useToast();
  const res = useResource<{ data: Delivery[] }>(url);
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const list = res.data?.data ?? [];

  const hasPending = list.some((d) => d.status === "pending");
  const reload = res.reload;
  useEffect(() => {
    if (!hasPending) return;
    const t = setInterval(() => void reload(), 5000);
    return () => clearInterval(t);
  }, [hasPending, reload]);

  async function redeliver(d: Delivery) {
    setBusy(d.id);
    try {
      const out = await api<Delivery>(`/api/account/webhooks/${encodeURIComponent(webhookId)}/deliveries/${encodeURIComponent(d.id)}/redeliver`, { method: "POST" });
      if (out.status === "delivered") toast.success("Livrat din nou", deliveryResult(out));
      else toast.error("Livrarea a eșuat din nou", deliveryResult(out));
      await res.reload();
      onChanged();
    } catch (e) {
      toast.error("Nu am putut retrimite", errorMessage(e));
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <SegmentedControl
        label="Filtrează livrările"
        size="sm"
        value={filter}
        onValueChange={(v) => setFilter(v as Filter)}
        options={[
          { value: "all", label: "Toate" },
          { value: "failed", label: "Eșuate" },
          { value: "pending", label: "În reîncercare" },
          { value: "delivered", label: "Livrate" },
        ]}
      />
      {res.loading ? (
        <div className="flex flex-col gap-2" aria-busy="true" aria-label="Se încarcă livrările">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} height={52} rounded="md" />
          ))}
        </div>
      ) : res.error && !res.data ? (
        <LoadError error={res.error} onRetry={res.reload} what="livrările" />
      ) : list.length === 0 ? (
        <p className="rounded-lg border border-dashed border-line-strong px-4 py-8 text-center text-sm text-muted">
          {filter === "all" ? "Nicio livrare încă. Apasă „Trimite test” ca să verifici endpoint-ul." : "Nicio livrare cu acest status."}
        </p>
      ) : (
        <ul className="flex flex-col divide-y divide-line rounded-lg border border-line" data-testid="deliveries">
          {list.map((d) => {
            const expanded = open === d.id;
            return (
              <li key={d.id}>
                <button
                  type="button"
                  aria-expanded={expanded}
                  onClick={() => setOpen(expanded ? null : d.id)}
                  className="flex w-full cursor-pointer items-center gap-3 px-3 py-2.5 text-left transition-colors duration-[120ms] hover:bg-hover"
                >
                  <span aria-hidden className="w-3 flex-none text-[10px] text-faint">
                    {expanded ? "▾" : "▸"}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="mono truncate text-[12px]">{d.event}</span>
                      <DeliveryBadge d={d} />
                    </span>
                    <span className="mt-0.5 block text-xs text-muted">
                      <span className="num">{deliveryResult(d)}</span> · {plural(d.attempts, "încercare", "încercări")} · <RelativeTime date={d.createdAt} />
                    </span>
                  </span>
                </button>
                {expanded && (
                  <div className="flex flex-col gap-3 border-t border-line bg-bg/40 px-3 py-3">
                    <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 text-xs">
                      <dt className="text-muted">ID</dt>
                      <dd className="mono [overflow-wrap:anywhere]">{d.id}</dd>
                      <dt className="text-muted">Creată</dt>
                      <dd>{formatDateTime(d.createdAt, { seconds: true })}</dd>
                      {d.error && (
                        <>
                          <dt className="text-muted">Eroare</dt>
                          <dd className="text-danger [overflow-wrap:anywhere]">{d.error}</dd>
                        </>
                      )}
                      {d.nextAttemptAt && d.status === "pending" && (
                        <>
                          <dt className="text-muted">Următoarea încercare</dt>
                          <dd>
                            <RelativeTime date={d.nextAttemptAt} />
                          </dd>
                        </>
                      )}
                    </dl>
                    <CodeBlock language="json" code={JSON.stringify(d.payload ?? {}, null, 2)} maxHeight={280} />
                    <div>
                      <Button size="sm" onClick={() => redeliver(d)} loading={busy === d.id}>
                        Retrimite
                      </Button>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
