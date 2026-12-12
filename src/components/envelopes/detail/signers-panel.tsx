"use client";

import Link from "next/link";
import { useState } from "react";
import {
  Badge,
  Button,
  ConfirmDialog,
  CopyButton,
  Dropdown,
  Field,
  Modal,
  SegmentedControl,
  StatusBadge,
  cx,
  useToast,
} from "@/components/ui";
import { api, ApiError, errorMessage } from "@/lib/client/api";
import { formatDateTime, plural } from "@/lib/client/format";
import { remindEnvelope, remindToast } from "../actions";
import { CHANNEL_LABEL, OTP_LABEL, contactLine, formatPhone, isEmail, normalizePhone } from "../labels";
import type { Channel, EnvelopeDetail, EnvelopeSigner, OtpChannel, PlanInfo } from "../types";

type Draft = { name: string; email: string; phone: string; channel: Channel; otpChannel: OtpChannel | null; role: "signer" | "cc" };

function validate(d: Draft, advanced: boolean) {
  const e: Partial<Record<keyof Draft, string>> = {};
  const phone = normalizePhone(d.phone);
  if (!d.name.trim()) e.name = "Completează numele.";
  if (d.email.trim() && !isEmail(d.email)) e.email = "Adresă de email invalidă.";
  if (phone === "invalid") e.phone = "Număr invalid. Ex.: 0722 123 456.";
  if (d.role === "cc") {
    if (!d.email.trim() && !phone) e.email = "Adaugă emailul sau telefonul.";
    return e;
  }
  if (d.channel === "email" && !d.email.trim()) e.email ??= "Necesar pentru invitația pe email.";
  if ((d.channel === "sms" || d.channel === "whatsapp") && !phone) e.phone ??= "Necesar pentru invitație.";
  if (advanced) {
    if (d.otpChannel === "email" && !d.email.trim()) e.email ??= "Necesar pentru codul de confirmare.";
    if ((d.otpChannel === "sms" || d.otpChannel === "whatsapp") && !phone) e.phone ??= "Necesar pentru codul de confirmare.";
  }
  return e;
}

/** Adăugare / editare semnatar după trimitere. */
function SignerDialog({
  open,
  onClose,
  detail,
  signer,
  plan,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  detail: EnvelopeDetail;
  signer: EnvelopeSigner | null;
  plan: PlanInfo;
  onSaved: (msg: string) => void;
}) {
  const advanced = detail.signatureLevel === "advanced";
  const [d, setD] = useState<Draft>(() => ({
    name: signer?.name ?? "",
    email: signer?.email ?? "",
    phone: signer?.phone ? formatPhone(signer.phone) : "",
    channel: (signer?.channel as Channel) ?? "email",
    otpChannel: (signer?.otpChannel as OtpChannel | null) ?? (advanced ? "email" : null),
    role: signer?.role ?? "signer",
  }));
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const errs = validate(d, advanced);
  const smsOk = plan.features.smsWhatsapp;

  async function save() {
    setShow(true);
    if (Object.keys(errs).length) return;
    setBusy(true);
    setError(null);
    const phone = normalizePhone(d.phone);
    const body = {
      name: d.name.trim(),
      email: d.email.trim() || null,
      phone: phone && phone !== "invalid" ? phone : null,
      channel: d.role === "cc" ? undefined : d.channel,
      otpChannel: d.role === "cc" ? null : advanced ? d.otpChannel : null,
      ...(signer ? {} : { role: d.role }),
    };
    try {
      if (signer) {
        await api(`/api/v1/envelopes/${detail.id}/signers/${signer.id}`, { method: "PATCH", json: body });
        const contactChanged =
          (body.email ?? null) !== (signer.email ?? null) || (body.phone ?? null) !== (signer.phone ?? null) || body.channel !== signer.channel;
        onSaved(contactChanged ? `Datele lui ${body.name} au fost actualizate. Linkul vechi nu mai funcționează.` : `Datele lui ${body.name} au fost actualizate.`);
      } else {
        await api(`/api/v1/envelopes/${detail.id}/signers`, { method: "POST", json: body });
        onSaved(`${body.name} a fost adăugat${d.role === "signer" && detail.signingOrder === "sequential" ? " la finalul ordinii" : ""}.`);
      }
      onClose();
    } catch (e) {
      setError(e instanceof ApiError && e.isPlanLimit ? `${errorMessage(e)} Vezi Abonament pentru upgrade.` : errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  const f = (k: keyof Draft) => (show ? errs[k] : undefined);

  return (
    <Modal
      open={open}
      onClose={busy ? () => {} : onClose}
      size="md"
      title={signer ? `Editează ${signer.name}` : "Adaugă destinatar"}
      description={
        signer
          ? "Dacă schimbi emailul, telefonul sau canalul, trimitem un link nou, iar cel vechi nu mai funcționează."
          : "Primește invitația imediat (sau la rândul lui, dacă semnarea e pe rând). Nu are câmpuri pe pagină: semnătura lui apare în certificatul din PDF-ul final."
      }
      footer={
        <>
          <Button onClick={onClose} disabled={busy}>
            Renunță
          </Button>
          <Button variant="primary" onClick={save} loading={busy}>
            {signer ? "Salvează" : "Adaugă"}
          </Button>
        </>
      }
    >
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        {!signer && (
          <SegmentedControl
            label="Rol"
            value={d.role}
            onValueChange={(v) => setD({ ...d, role: v as Draft["role"] })}
            options={[
              { value: "signer", label: "Semnează" },
              { value: "cc", label: "Primește copie" },
            ]}
          />
        )}
        <Field label="Nume" value={d.name} maxLength={120} autoFocus onChange={(e) => setD({ ...d, name: e.target.value })} error={f("name")} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Email"
            type="email"
            value={d.email}
            maxLength={254}
            onChange={(e) => setD({ ...d, email: e.target.value })}
            error={f("email")}
          />
          <Field
            label="Telefon"
            type="tel"
            value={d.phone}
            maxLength={32}
            placeholder="07xx xxx xxx"
            onChange={(e) => setD({ ...d, phone: e.target.value })}
            onBlur={() => {
              const p = normalizePhone(d.phone);
              if (p && p !== "invalid") setD({ ...d, phone: formatPhone(p) });
            }}
            error={f("phone")}
          />
        </div>
        {d.role === "signer" && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              as="select"
              label="Invitația pleacă prin"
              value={d.channel}
              onChange={(e) => setD({ ...d, channel: e.target.value as Channel })}
            >
              {(["email", "sms", "whatsapp", "link"] as Channel[]).map((c) => (
                <option key={c} value={c} disabled={(c === "sms" || c === "whatsapp") && !smsOk}>
                  {CHANNEL_LABEL[c]}
                  {(c === "sms" || c === "whatsapp") && !smsOk ? ` (plan ${plan.unlocks.smsWhatsapp ?? "superior"})` : ""}
                </option>
              ))}
            </Field>
            {advanced && (
              <Field
                as="select"
                label="Codul OTP prin"
                value={d.otpChannel ?? ""}
                onChange={(e) => setD({ ...d, otpChannel: (e.target.value || null) as OtpChannel | null })}
              >
                {(["sms", "whatsapp", "email"] as OtpChannel[]).map((c) => (
                  <option key={c} value={c} disabled={(c === "sms" || c === "whatsapp") && !smsOk}>
                    {OTP_LABEL[c]}
                  </option>
                ))}
              </Field>
            )}
          </div>
        )}
        {error && <p className="msg msg-error text-sm">{error}</p>}
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}

function Step({ label, at, tone }: { label: string; at: string | null; tone?: "ok" | "danger" | "accent" }) {
  if (!at) return null;
  return (
    <li className="flex items-baseline gap-2 text-xs">
      <span
        aria-hidden
        className={cx(
          "relative top-[-1px] h-1.5 w-1.5 flex-none rounded-full",
          tone === "ok" ? "bg-ok" : tone === "danger" ? "bg-danger" : tone === "accent" ? "bg-accent" : "bg-line-strong",
        )}
      />
      <span className="text-muted">{label}</span>
      <span className="num ml-auto text-faint">{formatDateTime(at)}</span>
    </li>
  );
}

export function SignersPanel({
  detail,
  plan,
  onChanged,
}: {
  detail: EnvelopeDetail;
  plan: PlanInfo;
  onChanged: () => void;
}) {
  const toast = useToast();
  const [editing, setEditing] = useState<EnvelopeSigner | "new" | null>(null);
  const [removing, setRemoving] = useState<EnvelopeSigner | null>(null);
  const sent = detail.status === "sent";
  const sequential = detail.signingOrder === "sequential";
  const editable = plan.features.editAfterSend;
  const list = [...detail.signers].sort((a, b) => {
    if (a.role !== b.role) return a.role === "signer" ? -1 : 1;
    return a.orderIndex - b.orderIndex;
  });
  const signing = list.filter((s) => s.role === "signer");
  const fieldCount = (id: string) => detail.fields.filter((f) => f.signerId === id).length;

  async function remind(s: EnvelopeSigner) {
    try {
      const t = remindToast(await remindEnvelope(detail.id, s.id));
      toast.show(t);
      onChanged();
    } catch (e) {
      toast.error("Reamintirea nu a plecat", errorMessage(e));
    }
  }

  async function resend(s: EnvelopeSigner) {
    try {
      const res = await api<{ delivery: { status: string } | null }>(`/api/v1/envelopes/${detail.id}/signers/${s.id}/resend`, {
        method: "POST",
        json: {},
      });
      const st = res.delivery?.status;
      if (st === "failed") toast.error("Invitația nu a plecat", "Verifică datele de contact.");
      else if (st === "logged") toast.show({ tone: "info", title: "Invitație retrimisă", description: "Canalul nu e configurat: mesajul e în Mesaje trimise." });
      else if (!res.delivery) toast.show({ tone: "info", title: "Fără canal de trimitere", description: `${s.name} primește linkul doar de la tine.` });
      else toast.success("Invitație retrimisă", `Către ${contactLine(s) || s.name}.`);
      onChanged();
    } catch (e) {
      toast.error("Nu am putut retrimite", errorMessage(e));
    }
  }

  const lockedHint = `Editarea după trimitere e inclusă din planul ${plan.unlocks.editAfterSend ?? "Pro"}.`;

  return (
    <section className="card overflow-hidden" aria-labelledby="signers-h">
      <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
        <h2 id="signers-h" className="text-md font-semibold">
          {sequential ? "Semnatari, în ordine" : "Semnatari"}
        </h2>
        <span className="num text-xs text-muted">
          {detail.progress.signed}/{detail.progress.total} {detail.progress.total === 1 ? "semnat" : "semnate"}
        </span>
      </div>
      <ol className="divide-y divide-line">
        {list.map((s) => {
          const i = signing.indexOf(s);
          const canAct = sent && s.role === "signer" && s.status !== "signed" && s.status !== "declined";
          const current = sent && s.isCurrent;
          const items = [
            ...(canAct && current ? [{ label: "Amintește", description: "Trimite o reamintire acum", onSelect: () => remind(s) }] : []),
            ...(canAct && current && s.channel !== "link"
              ? [{ label: "Retrimite invitația", description: "Pe același canal", onSelect: () => resend(s) }]
              : []),
            ...(canAct || (sent && s.role === "cc")
              ? [
                  { type: "separator" as const },
                  {
                    label: "Editează datele…",
                    disabled: !editable,
                    description: editable ? undefined : lockedHint,
                    onSelect: () => setEditing(s),
                  },
                  {
                    label: "Elimină…",
                    tone: "danger" as const,
                    disabled: !editable,
                    description: editable ? undefined : lockedHint,
                    onSelect: () => setRemoving(s),
                  },
                ]
              : []),
          ];
          return (
            <li key={s.id} className={cx("flex flex-col gap-2 px-4 py-3", current && "bg-accent-fill/40")}>
              <div className="flex items-start gap-2.5">
                {s.role === "signer" ? (
                  <span
                    className={cx(
                      "num mt-px grid h-6 w-6 flex-none place-items-center rounded-full border text-xs font-semibold",
                      s.status === "signed"
                        ? "border-ok/60 text-ok"
                        : s.status === "declined"
                          ? "border-danger/60 text-danger"
                          : current
                            ? "border-accent bg-accent-fill text-accent"
                            : "border-line-strong text-muted",
                    )}
                    aria-hidden
                  >
                    {s.status === "signed" ? "✓" : s.status === "declined" ? "✕" : sequential ? i + 1 : "○"}
                  </span>
                ) : (
                  <span className="mt-px grid h-6 w-6 flex-none place-items-center rounded-full border border-line text-[10px] text-muted" aria-hidden>
                    cc
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="truncate font-semibold">{s.name}</span>
                    {s.role === "signer" ? (
                      <StatusBadge kind="signer" status={s.status} />
                    ) : (
                      <Badge tone="neutral">primește copie</Badge>
                    )}
                    {current && s.status !== "viewed" && <span className="text-xs text-accent">la rând</span>}
                  </div>
                  <div className="mt-0.5 truncate text-xs text-muted">
                    {[contactLine(s) || "fără contact", s.role === "signer" ? CHANNEL_LABEL[s.channel as Channel] : null]
                      .filter(Boolean)
                      .join(" · ")}
                    {s.role === "signer" && fieldCount(s.id) === 0 ? " · fără câmpuri" : ""}
                  </div>
                </div>
                {items.length > 0 && (
                  <Dropdown
                    align="end"
                    minWidth={230}
                    label={`Acțiuni pentru ${s.name}`}
                    trigger={
                      <button
                        type="button"
                        aria-label={`Acțiuni pentru ${s.name}`}
                        className="grid h-7 w-7 flex-none cursor-pointer place-items-center rounded-md text-md text-muted transition-colors duration-[120ms] hover:bg-hover hover:text-text"
                      >
                        ⋯
                      </button>
                    }
                    items={items}
                  />
                )}
              </div>
              {(s.notifiedAt || s.viewedAt || s.signedAt || s.otpVerifiedAt || s.status === "declined") && (
                <ul className="ml-[34px] flex flex-col gap-1">
                  <Step label={s.role === "cc" ? "Copie trimisă" : "Invitație trimisă"} at={s.notifiedAt} />
                  <Step label="A deschis documentul" at={s.viewedAt} tone="accent" />
                  <Step label="Cod OTP verificat" at={s.otpVerifiedAt} tone="accent" />
                  <Step label="A semnat" at={s.signedAt} tone="ok" />
                  {s.status === "declined" && <Step label="A refuzat" at={s.signedAt ?? s.viewedAt ?? detail.completedAt ?? detail.createdAt} tone="danger" />}
                </ul>
              )}
              {s.status === "declined" && s.declineReason && (
                <p className="ml-[34px] rounded-md border border-danger/30 bg-danger-fill px-2.5 py-1.5 text-xs text-text">
                  „{s.declineReason}”
                </p>
              )}
              {canAct && s.signUrl && (
                <div className="ml-[34px] flex flex-wrap items-center gap-2">
                  <CopyButton value={s.signUrl} label="Copiază linkul" size="sm" />
                  {current && (
                    <Button size="sm" variant="ghost" onClick={() => remind(s)}>
                      Amintește
                    </Button>
                  )}
                  {!current && sequential && <span className="text-xs text-faint">primește invitația după semnatarul dinainte</span>}
                </div>
              )}
            </li>
          );
        })}
      </ol>
      {sent && (
        <div className="flex flex-wrap items-center gap-2 border-t border-line px-4 py-3">
          <Button size="sm" onClick={() => setEditing("new")} disabled={!editable} leading={<span aria-hidden>+</span>}>
            Adaugă destinatar
          </Button>
          {!editable && (
            <span className="flex items-center gap-1.5 text-xs text-muted">
              <Badge tone="accent">{plan.unlocks.editAfterSend ?? "Pro"}</Badge>
              <Link href="/app/settings/billing" className="link">
                Editarea după trimitere
              </Link>
            </span>
          )}
        </div>
      )}

      {editing && (
        <SignerDialog
          open
          onClose={() => setEditing(null)}
          detail={detail}
          signer={editing === "new" ? null : editing}
          plan={plan}
          onSaved={(msg) => {
            toast.success(msg);
            onChanged();
          }}
        />
      )}
      <ConfirmDialog
        open={removing !== null}
        onClose={() => setRemoving(null)}
        onConfirm={async () => {
          if (!removing) return;
          await api(`/api/v1/envelopes/${detail.id}/signers/${removing.id}`, { method: "DELETE" });
          toast.success(`${removing.name} a fost eliminat`, "Linkul lui nu mai funcționează.");
          onChanged();
        }}
        title={removing ? `Elimini pe ${removing.name}?` : ""}
        description={
          removing
            ? `Linkul de semnare nu mai funcționează${fieldCount(removing.id) ? `, iar ${fieldCount(removing.id) === 1 ? "câmpul lui se șterge" : `cele ${plural(fieldCount(removing.id), "câmp", "câmpuri")} ale lui se șterg`}` : ""}. Dacă e la rând, invitația trece la următorul semnatar.`
            : undefined
        }
        confirmLabel="Elimină"
        tone="danger"
      />
    </section>
  );
}
