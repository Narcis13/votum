"use client";

import Link from "next/link";
import { useState } from "react";
import { Badge, Button, Field, Message, Select, TagInput, useToast } from "@/components/ui";
import { api, errorMessage } from "@/lib/client/api";
import { plural } from "@/lib/client/format";
import { CHANNEL_HINT, CHANNEL_LABEL, OTP_LABEL, formatPhone, normalizePhone } from "@/components/envelopes/labels";
import type { Channel, EnvelopeDetail, OtpChannel, PlanInfo, SystemInfo, TemplateDetail } from "@/components/envelopes/types";
import { SentState } from "@/components/envelopes/wizard/step-send";
import { signerErrors, type SignerErrors } from "@/components/envelopes/wizard/step-signers";
import type { DraftSigner } from "@/components/envelopes/wizard/draft-state";

type Person = { name: string; email: string; phone: string; channel: Channel; otpChannel: OtpChannel | null };

export function UseTemplate({
  template,
  plan,
  system,
  tagSuggestions,
}: {
  template: TemplateDetail;
  plan: PlanInfo;
  system: SystemInfo;
  tagSuggestions: string[];
}) {
  const toast = useToast();
  const roles = [...template.roles].sort((a, b) => a.order - b.order);
  const advanced = template.signatureLevel === "advanced";
  const [people, setPeople] = useState<Record<string, Person>>(() =>
    Object.fromEntries(roles.map((r) => [r.key, { name: "", email: "", phone: "", channel: "email", otpChannel: advanced ? "email" : null }])),
  );
  const [title, setTitle] = useState(template.name);
  const [message, setMessage] = useState(template.message ?? "");
  const [tags, setTags] = useState<string[]>(template.tags);
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<EnvelopeDetail | null>(null);
  const smsOk = plan.features.smsWhatsapp;
  const fieldsFor = (key: string) => template.fields.filter((f) => f.roleKey === key).length;

  const errorsOf = (p: Person): SignerErrors =>
    signerErrors(
      { ...p, key: "", serverId: null, role: "signer", templateRole: null, roleLabel: null } satisfies DraftSigner,
      template.signatureLevel,
    );
  const allErrors = roles.map((r) => errorsOf(people[r.key]));
  const invalid = allErrors.some((e) => Object.keys(e).length > 0) || !title.trim();
  const used = new Set<"email" | "sms" | "whatsapp">();
  for (const r of roles) {
    const p = people[r.key];
    if (p.channel !== "link") used.add(p.channel);
    if (advanced && p.otpChannel) used.add(p.otpChannel);
  }
  const unconfigured = [...used].filter((c) => !system.channels[c]);

  async function send() {
    setShow(true);
    if (invalid) {
      requestAnimationFrame(() => document.querySelector<HTMLElement>("[aria-invalid='true']")?.focus());
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await api<{ envelopeId: string }>(`/api/v1/templates/${template.id}/send`, {
        method: "POST",
        json: {
          title: title.trim(),
          ...(message.trim() ? { message: message.trim() } : {}),
          ...(plan.features.tags ? { tags } : {}),
          signers: roles.map((r) => {
            const p = people[r.key];
            const phone = normalizePhone(p.phone);
            return {
              role: r.key,
              name: p.name.trim(),
              ...(p.email.trim() ? { email: p.email.trim() } : {}),
              ...(phone && phone !== "invalid" ? { phone } : {}),
              channel: p.channel,
              ...(advanced ? { otpChannel: p.otpChannel } : {}),
            };
          }),
        },
      });
      const detail = await api<EnvelopeDetail>(`/api/v1/envelopes/${res.envelopeId}`);
      setSent(detail);
      window.scrollTo({ top: 0 });
      toast.success("Trimis la semnat", plural(roles.length, "semnatar", "semnatari"));
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  if (sent) return <SentState detail={sent} onNew={() => window.location.reload()} />;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Link href="/app/templates" className="text-sm text-muted hover:text-text">
          ← Șabloane
        </Link>
        <div className="eyebrow mt-3">Folosește șablonul</div>
        <h1 className="mt-1 text-xl font-bold leading-tight tracking-[-0.01em] sm:text-2xl">{template.name}</h1>
        <p className="mt-1 text-sm text-muted">
          {plural(template.documents.length, "document", "documente")} · {plural(template.fields.length, "câmp plasat", "câmpuri plasate")} ·{" "}
          {template.signingOrder === "sequential" ? "semnare pe rând" : "toți semnează odată"} · {advanced ? "semnătură avansată cu OTP" : "semnătură simplă"}
        </p>
      </div>

      {template.fields.length === 0 && (
        <Message tone="warn" title="Șablonul nu are câmpuri plasate" action={<Button size="sm" href={`/app/templates/${template.id}`}>Editează șablonul</Button>}>
          Poți trimite oricum: semnăturile apar în certificatul de la finalul PDF-ului sigilat.
        </Message>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,360px)]">
        <ol className="flex min-w-0 flex-col gap-3">
          {roles.map((r, i) => {
            const p = people[r.key];
            const e = show ? allErrors[i] : {};
            const set = (patch: Partial<Person>) => setPeople((all) => ({ ...all, [r.key]: { ...all[r.key], ...patch } }));
            const id = `use-${r.key}`;
            return (
              <li key={r.key} className="card flex flex-col gap-3 p-4">
                <div className="flex items-center gap-2.5">
                  <span className="num grid h-6 w-6 flex-none place-items-center rounded-full border border-line-strong text-xs text-muted">{i + 1}</span>
                  <span className="font-semibold">{r.label}</span>
                  <span className="num ml-auto text-xs text-muted">{plural(fieldsFor(r.key), "câmp", "câmpuri")}</span>
                </div>
                <div className="grid gap-3 sm:grid-cols-3">
                  <Field id={`${id}-name`} label="Nume" value={p.name} maxLength={120} placeholder="Prenume Nume" onChange={(ev) => set({ name: ev.target.value })} error={e.name} aria-invalid={Boolean(e.name) || undefined} />
                  <Field id={`${id}-email`} label="Email" type="email" value={p.email} maxLength={254} placeholder="nume@firma.ro" onChange={(ev) => set({ email: ev.target.value })} error={e.email} aria-invalid={Boolean(e.email) || undefined} />
                  <Field
                    id={`${id}-phone`}
                    label="Telefon"
                    type="tel"
                    value={p.phone}
                    maxLength={32}
                    placeholder="07xx xxx xxx"
                    onChange={(ev) => set({ phone: ev.target.value })}
                    onBlur={() => {
                      const n = normalizePhone(p.phone);
                      if (n && n !== "invalid") set({ phone: formatPhone(n) });
                    }}
                    error={e.phone}
                    aria-invalid={Boolean(e.phone) || undefined}
                  />
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="flex flex-col gap-1.5">
                    <label htmlFor={`${id}-ch`} className="text-sm font-semibold text-muted">
                      Invitația pleacă prin
                    </label>
                    <Select
                      id={`${id}-ch`}
                      value={p.channel}
                      onChange={(ev) => set({ channel: ev.target.value as Channel })}
                      options={(["email", "sms", "whatsapp", "link"] as Channel[]).map((c) => ({
                        value: c,
                        label: (c === "sms" || c === "whatsapp") && !smsOk ? `${CHANNEL_LABEL[c]} (plan ${plan.unlocks.smsWhatsapp ?? "superior"})` : CHANNEL_LABEL[c],
                        disabled: (c === "sms" || c === "whatsapp") && !smsOk,
                      }))}
                    />
                    <span className="text-xs text-muted">{CHANNEL_HINT[p.channel]}</span>
                  </div>
                  {advanced && (
                    <div className="flex flex-col gap-1.5">
                      <label htmlFor={`${id}-otp`} className="text-sm font-semibold text-muted">
                        Codul OTP prin
                      </label>
                      <Select
                        id={`${id}-otp`}
                        value={p.otpChannel ?? ""}
                        onChange={(ev) => set({ otpChannel: (ev.target.value || null) as OtpChannel | null })}
                        options={(["sms", "whatsapp", "email"] as OtpChannel[]).map((c) => ({
                          value: c,
                          label: OTP_LABEL[c],
                          disabled: (c === "sms" || c === "whatsapp") && !smsOk,
                        }))}
                      />
                      {e.otp && <span className="text-xs text-danger">{e.otp}</span>}
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ol>

        <aside className="flex min-w-0 flex-col gap-4">
          <Field label="Titlu" value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} error={show && !title.trim() ? "Completează titlul." : undefined} />
          <Field as="textarea" label="Mesaj" optional rows={4} maxLength={5000} value={message} onChange={(e) => setMessage(e.target.value)} />
          <div className="flex flex-col gap-1.5">
            <label htmlFor="use-tags" className="flex items-center gap-2 text-sm font-semibold text-muted">
              Etichete {!plan.features.tags && <Badge tone="accent">{plan.unlocks.tags ?? "Business"}</Badge>}
            </label>
            <TagInput id="use-tags" value={tags} onChange={setTags} suggestions={tagSuggestions} maxTags={20} disabled={!plan.features.tags} />
          </div>
          {unconfigured.length > 0 && (
            <Message tone="warn">
              {unconfigured.map((c) => (c === "email" ? "Emailul" : CHANNEL_LABEL[c])).join(", ")} nu {unconfigured.length === 1 ? "este configurat" : "sunt configurate"} pe server: mesajele ajung doar în Mesaje trimise.
            </Message>
          )}
          {error && (
            <Message tone="error" title="Nu am putut trimite">
              {error}
            </Message>
          )}
          <div className="flex flex-col gap-2">
            <Button variant="primary" size="lg" block onClick={send} loading={busy}>
              Trimite la semnat
            </Button>
            <Button variant="ghost" block href={`/app/new?template=${template.id}`}>
              Personalizează înainte de trimitere
            </Button>
            <p className="text-center text-xs text-muted">Personalizarea deschide o ciornă unde poți muta câmpuri, adăuga fișiere sau persoane.</p>
          </div>
        </aside>
      </div>
    </div>
  );
}
