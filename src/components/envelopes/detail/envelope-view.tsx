"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Badge,
  Button,
  CopyButton,
  DescriptionList,
  Dropdown,
  Message,
  PageHeader,
  StatusBadge,
  TagInput,
  useToast,
} from "@/components/ui";
import { api, errorMessage } from "@/lib/client/api";
import { formatBytes, formatDate, formatDateTime, plural } from "@/lib/client/format";
import { remindEnvelope, remindToast, VoidDialog } from "../actions";
import { CHANNEL_LABEL } from "../labels";
import type { AuditResponse, EnvelopeDetail, OutboxMessage, PlanInfo } from "../types";
import { AuditPanel, MessagesPanel } from "./audit-panel";
import { SignersPanel } from "./signers-panel";
import { EnvelopeViewer } from "./viewer";

const POLL_MS = 8000;

function useVisible() {
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    const on = () => setVisible(document.visibilityState === "visible");
    document.addEventListener("visibilitychange", on);
    return () => document.removeEventListener("visibilitychange", on);
  }, []);
  return visible;
}

function signature(d: EnvelopeDetail) {
  return [d.status, d.audit.length, d.messages.length, d.signers.map((s) => `${s.id}:${s.status}:${s.name}:${s.email}:${s.phone}:${s.channel}`).join("|"), d.tags.join(",")].join("#");
}

export function EnvelopeView({ initial, plan, tagSuggestions }: { initial: EnvelopeDetail; plan: PlanInfo; tagSuggestions: string[] }) {
  const router = useRouter();
  const toast = useToast();
  const [detail, setDetail] = useState(initial);
  const [audit, setAudit] = useState<AuditResponse | null>(null);
  const [auditError, setAuditError] = useState<string | null>(null);
  const [messages, setMessages] = useState<OutboxMessage[] | null>(null);
  const [msgError, setMsgError] = useState<string | null>(null);
  const [voidOpen, setVoidOpen] = useState(false);
  const [sealedOpen, setSealedOpen] = useState(false);
  const [editingTags, setEditingTags] = useState(false);
  const [tags, setTags] = useState<string[]>(initial.tags);
  const [savingTags, setSavingTags] = useState(false);
  const [reminding, setReminding] = useState(false);
  const visible = useVisible();
  const sig = useRef(signature(initial));

  const loadSide = useCallback((id: string) => {
    api<AuditResponse>(`/api/v1/envelopes/${id}/audit`).then(
      (a) => {
        setAudit(a);
        setAuditError(null);
      },
      (e) => setAuditError(errorMessage(e)),
    );
    api<{ data: OutboxMessage[] }>(`/api/account/messages?envelopeId=${encodeURIComponent(id)}`).then(
      (m) => {
        setMessages(m.data);
        setMsgError(null);
      },
      (e) => setMsgError(errorMessage(e)),
    );
  }, []);

  const reload = useCallback(async () => {
    try {
      const d = await api<EnvelopeDetail>(`/api/v1/envelopes/${initial.id}`);
      const s = signature(d);
      if (s !== sig.current) {
        sig.current = s;
        setDetail(d);
        loadSide(d.id);
        if (d.status !== "sent" && d.status !== initial.status) router.refresh();
      }
    } catch {
      // o eroare de rețea trecătoare nu merită un mesaj; reîncercăm la următorul ciclu
    }
  }, [initial.id, initial.status, loadSide, router]);

  useEffect(() => {
    loadSide(initial.id);
  }, [initial.id, loadSide]);

  // reîmprospătare ușoară cât timp documentul e în semnare și tab-ul e vizibil
  useEffect(() => {
    if (detail.status !== "sent" || !visible) return;
    // la revenirea în tab: o verificare aproape imediată, apoi periodic
    const first = setTimeout(() => void reload(), 400);
    const t = setInterval(() => void reload(), POLL_MS);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, [detail.status, visible, reload]);

  const d = detail;
  const signing = d.signers.filter((s) => s.role === "signer");
  const sorted = [...d.documents].sort((a, b) => a.orderIndex - b.orderIndex);
  const declined = signing.find((s) => s.status === "declined");

  async function remindAll() {
    setReminding(true);
    try {
      toast.show(remindToast(await remindEnvelope(d.id)));
      void reload();
    } catch (e) {
      toast.error("Reamintirea nu a plecat", errorMessage(e));
    } finally {
      setReminding(false);
    }
  }

  async function duplicate() {
    try {
      const copy = await api<EnvelopeDetail>(`/api/v1/envelopes/${d.id}/duplicate`, { method: "POST" });
      toast.success("Copie creată", "Ai o ciornă nouă cu aceleași documente și semnatari.");
      router.push(`/app/new?draft=${copy.id}`);
    } catch (e) {
      toast.error("Nu am putut duplica", errorMessage(e));
    }
  }

  async function saveTags() {
    setSavingTags(true);
    try {
      const next = await api<EnvelopeDetail>(`/api/v1/envelopes/${d.id}`, { method: "PATCH", json: { tags } });
      setDetail(next);
      sig.current = signature(next);
      setEditingTags(false);
      loadSide(d.id);
      toast.success("Etichete salvate");
    } catch (e) {
      toast.error("Etichetele nu s-au salvat", errorMessage(e));
    } finally {
      setSavingTags(false);
    }
  }

  const originals = sorted.map((doc) => ({ label: doc.fileName, description: `${doc.pageCount} pag. · ${formatBytes(doc.sizeBytes)}`, href: doc.url, external: true }));

  const more = [
    { label: "Duplică", description: "Ciornă nouă cu aceleași documente", onSelect: duplicate },
    { type: "label" as const, label: sorted.length > 1 ? "Originalele" : "Originalul" },
    ...originals,
    ...(d.status === "sent" ? [{ type: "separator" as const }, { label: "Anulează…", tone: "danger" as const, onSelect: () => setVoidOpen(true) }] : []),
  ];

  const actions = (
    <>
      {d.status === "sent" && (
        <Button onClick={remindAll} loading={reminding}>
          Amintește tuturor
        </Button>
      )}
      {d.status === "completed" && (
        <Button variant="primary" href={d.links.download ?? `/api/v1/envelopes/${d.id}/download`}>
          Descarcă PDF sigilat
        </Button>
      )}
      <Dropdown align="end" minWidth={240} label="Mai multe acțiuni" trigger={<Button trailing={<span aria-hidden>▾</span>}>Mai multe</Button>} items={more} />
    </>
  );

  const meta = (
    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-sm text-muted">
      <StatusBadge kind="envelope" status={d.status} />
      {d.testMode && <Badge tone="warn">mod test</Badge>}
      <span>
        {d.sentAt ? `Trimis ${formatDateTime(d.sentAt)}` : `Creat ${d.createdAt ? formatDateTime(d.createdAt) : ""}`} de {d.sender.name}
      </span>
      <span aria-hidden>·</span>
      <span>{plural(sorted.length, "document", "documente")}</span>
      {d.templateId && (
        <>
          <span aria-hidden>·</span>
          <Link href={`/app/templates/${d.templateId}`} className="hover:text-text">
            din șablon
          </Link>
        </>
      )}
    </div>
  );

  const facts = [
    { term: "Semnare", detail: `${d.signingOrder === "sequential" ? "Pe rând" : "Toți odată"} · ${d.signatureLevel === "advanced" ? "avansată cu OTP" : "simplă"}` },
    ...(d.expiresAt && d.status === "sent" ? [{ term: "Expiră", detail: formatDate(d.expiresAt) }] : []),
    ...(d.status === "sent"
      ? [{ term: "Reamintiri", detail: d.reminderDays ? `la ${plural(d.reminderDays, "zi", "zile")}${d.lastReminderAt ? ` · ultima ${formatDateTime(d.lastReminderAt)}` : ""}` : "dezactivate" }]
      : []),
    ...(d.completedAt ? [{ term: "Finalizat", detail: formatDateTime(d.completedAt) }] : []),
    ...(d.voidedAt ? [{ term: "Anulat", detail: formatDateTime(d.voidedAt) }] : []),
    { term: "ID", detail: <span className="mono text-xs">{d.id}</span> },
  ];

  return (
    <div className="flex flex-col gap-5">
      <PageHeader className="!mb-0" back={{ href: "/app", label: "Documente" }} title={d.title} meta={meta} actions={actions} />

      {/* etichete */}
      {(plan.features.tags || d.tags.length > 0) && (
        <div className="-mt-1 flex flex-wrap items-center gap-2">
          {editingTags ? (
            <div className="flex w-full flex-col gap-2 sm:flex-row sm:items-start">
              <TagInput value={tags} onChange={setTags} suggestions={tagSuggestions} maxTags={20} label="Etichete" className="min-w-0 flex-1" />
              <div className="flex gap-2">
                <Button size="sm" variant="primary" onClick={saveTags} loading={savingTags}>
                  Salvează
                </Button>
                <Button
                  size="sm"
                  onClick={() => {
                    setTags(d.tags);
                    setEditingTags(false);
                  }}
                >
                  Renunță
                </Button>
              </div>
            </div>
          ) : (
            <>
              {d.tags.map((t) => (
                <a key={t} href={`/app?tag=${encodeURIComponent(t)}`} className="chip h-6 px-2 text-xs">
                  {t}
                </a>
              ))}
              {plan.features.tags && (
                <button
                  type="button"
                  onClick={() => {
                    setTags(d.tags);
                    setEditingTags(true);
                  }}
                  className="cursor-pointer text-xs text-muted hover:text-text"
                >
                  {d.tags.length ? "Editează etichetele" : "+ Adaugă etichete"}
                </button>
              )}
            </>
          )}
        </div>
      )}

      {/* stare */}
      {d.status === "completed" && (
        <Message
          tone="ok"
          title="Semnat de toți și sigilat"
          action={
            <Button size="sm" href={`/verify`}>
              Verifică
            </Button>
          }
        >
          <span className="block">
            Sigiliul electronic și istoricul sunt în PDF. Oricine îl poate verifica încărcându-l pe pagina de verificare.
          </span>
          {d.sealedHash && (
            <span className="mt-1.5 flex flex-wrap items-center gap-2">
              <span className="text-xs text-muted">SHA-256</span>
              <span className="mono break-all text-xs">{d.sealedHash}</span>
              <CopyButton value={d.sealedHash} label="Copiază" size="sm" variant="ghost" />
            </span>
          )}
        </Message>
      )}
      {d.status === "declined" && declined && (
        <Message tone="error" title={`${declined.name} a refuzat să semneze`}>
          {declined.declineReason ? `Motiv: „${declined.declineReason}”. ` : ""}Documentul nu mai poate fi semnat. Îl poți duplica, corecta și retrimite.
        </Message>
      )}
      {d.status === "voided" && (
        <Message tone="warn" title="Document anulat">
          {d.voidReason ? `Motiv: „${d.voidReason}”. ` : ""}Linkurile de semnare nu mai funcționează.
        </Message>
      )}
      {d.status === "expired" && (
        <Message tone="warn" title="Termenul de semnare a expirat">
          Linkurile nu mai funcționează. Duplică documentul ca să-l retrimiți cu un termen nou.
        </Message>
      )}
      {d.status === "sent" && d.testMode && (
        <Message tone="info" title="Document în mod test">
          Creat cu o cheie API de test: nu consumă din limită și nu are valoare juridică.
        </Message>
      )}

      <div className="grid min-w-0 gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="order-2 flex min-w-0 flex-col gap-5 lg:order-1">
          {d.status === "completed" && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex rounded-md border border-line p-0.5" role="group" aria-label="Previzualizare">
                {[
                  { v: false, label: "Originale cu câmpuri" },
                  { v: true, label: "PDF sigilat" },
                ].map((o) => (
                  <button
                    key={String(o.v)}
                    type="button"
                    aria-pressed={sealedOpen === o.v}
                    onClick={() => setSealedOpen(o.v)}
                    className={
                      sealedOpen === o.v
                        ? "h-7 cursor-pointer rounded-[5px] bg-accent-fill px-3 text-sm font-semibold text-accent"
                        : "h-7 cursor-pointer rounded-[5px] px-3 text-sm text-muted hover:text-text"
                    }
                  >
                    {o.label}
                  </button>
                ))}
              </div>
              {sealedOpen && <span className="text-xs text-faint">Accesarea PDF-ului sigilat apare în istoric.</span>}
            </div>
          )}
          <EnvelopeViewer key={sealedOpen ? "sealed" : "orig"} detail={d} sealedOpen={sealedOpen} />
          <AuditPanel detail={d} audit={audit} error={auditError} onRetry={() => loadSide(d.id)} />
        </div>
        <aside className="order-1 flex min-w-0 flex-col gap-5 lg:order-2">
          <SignersPanel detail={d} plan={plan} onChanged={() => void reload()} />
          {d.attachments.length > 0 && (
            <section className="card overflow-hidden" aria-labelledby="att-h">
              <h2 id="att-h" className="border-b border-line px-4 py-3 text-md font-semibold">
                Fișiere încărcate de semnatari
              </h2>
              <ul className="divide-y divide-line">
                {d.attachments.map((a) => (
                  <li key={a.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
                    <a href={a.url} className="min-w-0 truncate hover:text-accent">
                      {a.fileName}
                    </a>
                    <span className="num flex-none text-xs text-muted">{formatBytes(a.sizeBytes)}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <section className="card px-4 py-3" aria-label="Detalii">
            <DescriptionList items={facts} termWidth="sm" />
          </section>
          <MessagesPanel messages={messages} error={msgError} onRetry={() => loadSide(d.id)} />
          {d.message && (
            <section className="card px-4 py-3">
              <div className="eyebrow mb-1">Mesajul către semnatari</div>
              <p className="whitespace-pre-wrap text-sm text-muted">{d.message}</p>
            </section>
          )}
          {d.status === "sent" && signing.some((s) => s.channel === "link") && (
            <p className="text-xs text-muted">
              Semnatarii cu „{CHANNEL_LABEL.link}” nu primesc nimic de la noi: copiază-le linkul din lista de mai sus.
            </p>
          )}
        </aside>
      </div>

      <VoidDialog
        open={voidOpen}
        onClose={() => setVoidOpen(false)}
        envelopeId={d.id}
        title={d.title}
        onVoided={() => {
          toast.success("Document anulat", "Semnatarii nu mai pot semna.");
          void reload();
        }}
      />
    </div>
  );
}
