"use client";

import Link from "next/link";
import { useState, type DragEvent } from "react";
import { Badge, Button, Message, RadioGroup, SegmentedControl, Select, cx } from "@/components/ui";
import { plural } from "@/lib/client/format";
import { CHANNEL_HINT, CHANNEL_LABEL, OTP_LABEL, formatPhone, isEmail, normalizePhone } from "../labels";
import type { Channel, Me, OtpChannel, PlanInfo, SystemInfo } from "../types";
import { tempKey, type DraftSettings, type DraftSigner } from "./draft";

export type SignerErrors = Partial<Record<"name" | "email" | "phone" | "otp", string>>;

/** Problemele unui semnatar (aceleași reguli ca serverul la trimitere). */
export function signerErrors(s: DraftSigner, level: DraftSettings["signatureLevel"]): SignerErrors {
  const e: SignerErrors = {};
  const email = s.email.trim();
  const phone = normalizePhone(s.phone);
  if (!s.name.trim()) e.name = "Completează numele.";
  if (email && !isEmail(email)) e.email = "Adresă de email invalidă.";
  if (phone === "invalid") e.phone = "Număr invalid. Ex.: 0722 123 456 sau +40 722 123 456.";
  if (s.role === "cc") {
    if (!email && !phone && !e.email) e.email = "Adaugă emailul sau telefonul ca să primească copia.";
    return e;
  }
  if (s.channel === "email" && !email && !e.email) e.email = "Necesar pentru invitația pe email.";
  if ((s.channel === "sms" || s.channel === "whatsapp") && !phone && !e.phone) {
    e.phone = `Necesar pentru invitația pe ${CHANNEL_LABEL[s.channel]}.`;
  }
  if (level === "advanced") {
    if (!s.otpChannel) e.otp = "Alege unde primește codul.";
    else if (s.otpChannel === "email" && !email && !e.email) e.email = "Necesar pentru codul de confirmare.";
    else if ((s.otpChannel === "sms" || s.otpChannel === "whatsapp") && !phone && !e.phone) {
      e.phone = "Necesar pentru codul de confirmare.";
    }
  }
  return e;
}

export function hasErrors(e: SignerErrors) {
  return Object.keys(e).length > 0;
}

export function newSigner(partial: Partial<DraftSigner> = {}, level: DraftSettings["signatureLevel"] = "simple"): DraftSigner {
  return {
    key: tempKey("sgn"),
    serverId: null,
    name: "",
    email: "",
    phone: "",
    role: "signer",
    channel: "email",
    otpChannel: level === "advanced" ? "email" : null,
    templateRole: null,
    roleLabel: null,
    ...partial,
  };
}

function ProBadge({ name }: { name?: string }) {
  return (
    <Badge tone="accent" className="px-[5px] text-[9px]">
      {name ?? "Pro"}
    </Badge>
  );
}

function SignerCard({
  s,
  index,
  sequential,
  total,
  level,
  plan,
  showErrors,
  onChange,
  onRemove,
  onMove,
  dragProps,
  dropping,
}: {
  s: DraftSigner;
  index: number;
  sequential: boolean;
  total: number;
  level: DraftSettings["signatureLevel"];
  plan: PlanInfo;
  showErrors: boolean;
  onChange: (patch: Partial<DraftSigner>) => void;
  onRemove: () => void;
  onMove: (dir: -1 | 1) => void;
  dragProps: Record<string, unknown>;
  dropping: boolean;
}) {
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const errs = signerErrors(s, level);
  const show = (k: keyof SignerErrors) => (showErrors || touched[k] ? errs[k] : undefined);
  const phone = normalizePhone(s.phone);
  const id = `sg-${s.key}`;
  const smsOk = plan.features.smsWhatsapp;
  const label = s.name.trim() || (s.roleLabel ? `${s.roleLabel}` : `Persoana ${index + 1}`);

  const channels: Channel[] = ["email", "sms", "whatsapp", "link"];

  return (
    <li
      className={cx(
        "card relative flex flex-col gap-3 p-3 transition-colors duration-[120ms] sm:p-4",
        dropping && "border-accent",
      )}
      aria-label={`${s.role === "cc" ? "Destinatar în copie" : "Semnatar"} ${index + 1}: ${label}`}
      {...dragProps}
    >
      <div className="flex items-center gap-2.5">
        {sequential && s.role === "signer" ? (
          <span
            className="num grid h-6 w-6 flex-none cursor-grab place-items-center rounded-full border border-accent/50 bg-accent-fill text-xs font-bold text-accent active:cursor-grabbing"
            title="Ordinea de semnare — trage cardul ca s-o schimbi"
          >
            {index + 1}
          </span>
        ) : (
          <span className="num grid h-6 w-6 flex-none place-items-center rounded-full border border-line-strong text-xs text-muted">
            {index + 1}
          </span>
        )}
        <span className="min-w-0 flex-1 truncate text-base font-semibold">
          {label}
          {s.templateRole && s.roleLabel && (
            <span className="ml-2 text-xs font-normal text-muted">rol din șablon</span>
          )}
        </span>
        <span className="flex flex-none items-center">
          <button
            type="button"
            aria-label={`Mută ${label} mai sus`}
            disabled={index === 0}
            onClick={() => onMove(-1)}
            className="grid h-7 w-7 cursor-pointer place-items-center rounded-md text-muted transition-colors duration-[120ms] hover:bg-hover hover:text-text disabled:cursor-not-allowed disabled:opacity-30"
          >
            ↑
          </button>
          <button
            type="button"
            aria-label={`Mută ${label} mai jos`}
            disabled={index === total - 1}
            onClick={() => onMove(1)}
            className="grid h-7 w-7 cursor-pointer place-items-center rounded-md text-muted transition-colors duration-[120ms] hover:bg-hover hover:text-text disabled:cursor-not-allowed disabled:opacity-30"
          >
            ↓
          </button>
          <button
            type="button"
            aria-label={`Elimină ${label}`}
            onClick={onRemove}
            className="ml-1 grid h-7 w-7 cursor-pointer place-items-center rounded-md text-[11px] text-muted transition-colors duration-[120ms] hover:bg-hover hover:text-danger"
          >
            ✕
          </button>
        </span>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1.1fr_1.2fr_1fr]">
        <div className="flex min-w-0 flex-col gap-1.5">
          <label htmlFor={`${id}-name`} className="text-sm font-semibold text-muted">
            Nume
          </label>
          <input
            id={`${id}-name`}
            className="input h-9 py-0"
            value={s.name}
            maxLength={120}
            autoComplete="off"
            placeholder={s.roleLabel ? `Cine e „${s.roleLabel}”?` : "Prenume Nume"}
            aria-invalid={Boolean(show("name")) || undefined}
            onChange={(e) => onChange({ name: e.target.value })}
            onBlur={() => setTouched((t) => ({ ...t, name: true }))}
          />
          {show("name") && <p className="text-xs text-danger">{show("name")}</p>}
        </div>
        <div className="flex min-w-0 flex-col gap-1.5">
          <label htmlFor={`${id}-email`} className="text-sm font-semibold text-muted">
            Email
            {s.channel !== "email" && s.otpChannel !== "email" && s.role !== "cc" && (
              <span className="ml-1.5 font-normal text-faint">opțional</span>
            )}
          </label>
          <input
            id={`${id}-email`}
            type="email"
            inputMode="email"
            className="input h-9 py-0"
            value={s.email}
            maxLength={254}
            autoComplete="off"
            spellCheck={false}
            placeholder="nume@firma.ro"
            aria-invalid={Boolean(show("email")) || undefined}
            onChange={(e) => onChange({ email: e.target.value })}
            onBlur={() => setTouched((t) => ({ ...t, email: true }))}
          />
          {show("email") && <p className="text-xs text-danger">{show("email")}</p>}
        </div>
        <div className="flex min-w-0 flex-col gap-1.5 sm:col-span-2 lg:col-span-1">
          <label htmlFor={`${id}-phone`} className="text-sm font-semibold text-muted">
            Telefon
            {s.channel !== "sms" && s.channel !== "whatsapp" && s.otpChannel !== "sms" && s.otpChannel !== "whatsapp" && (
              <span className="ml-1.5 font-normal text-faint">opțional</span>
            )}
          </label>
          <input
            id={`${id}-phone`}
            type="tel"
            inputMode="tel"
            className="input num h-9 py-0"
            value={s.phone}
            maxLength={32}
            autoComplete="off"
            placeholder="07xx xxx xxx"
            aria-invalid={Boolean(show("phone")) || undefined}
            onChange={(e) => onChange({ phone: e.target.value })}
            onBlur={() => {
              setTouched((t) => ({ ...t, phone: true }));
              if (phone && phone !== "invalid") onChange({ phone: formatPhone(phone) });
            }}
          />
          {show("phone") ? (
            <p className="text-xs text-danger">{show("phone")}</p>
          ) : phone && phone !== "invalid" && formatPhone(phone) !== s.phone.trim() ? (
            <p className="num text-xs text-muted">Se trimite la {formatPhone(phone)}</p>
          ) : null}
        </div>
      </div>

      <div className="flex flex-col gap-3 border-t border-line pt-3 lg:flex-row lg:items-start lg:gap-5">
        <div className="flex min-w-0 flex-col gap-1.5">
          <span className="text-sm font-semibold text-muted">Rol</span>
          <SegmentedControl
            label={`Rolul lui ${label}`}
            size="sm"
            value={s.role}
            onValueChange={(v) => onChange({ role: v as DraftSigner["role"] })}
            options={[
              { value: "signer", label: "Semnează" },
              { value: "cc", label: "Primește copie" },
            ]}
          />
        </div>
        {s.role === "signer" && (
          <div className="flex min-w-0 flex-col gap-1.5">
            <span className="text-sm font-semibold text-muted">Invitația pleacă prin</span>
            <SegmentedControl
              label={`Canalul invitației pentru ${label}`}
              size="sm"
              value={s.channel}
              onValueChange={(v) => onChange({ channel: v as Channel })}
              options={channels.map((c) => ({
                value: c,
                disabled: (c === "sms" || c === "whatsapp") && !smsOk,
                label:
                  (c === "sms" || c === "whatsapp") && !smsOk ? (
                    <>
                      {CHANNEL_LABEL[c]} <ProBadge name={plan.unlocks.smsWhatsapp} />
                    </>
                  ) : (
                    CHANNEL_LABEL[c]
                  ),
              }))}
            />
            <span className="text-xs text-muted">{CHANNEL_HINT[s.channel]}</span>
          </div>
        )}
        {s.role === "signer" && level === "advanced" && (
          <div className="flex min-w-0 flex-col gap-1.5 lg:w-44">
            <label htmlFor={`${id}-otp`} className="text-sm font-semibold text-muted">
              Codul OTP prin
            </label>
            <Select
              id={`${id}-otp`}
              size="sm"
              value={s.otpChannel ?? ""}
              placeholder="Alege"
              invalid={Boolean(show("otp"))}
              onChange={(e) => onChange({ otpChannel: (e.target.value || null) as OtpChannel | null })}
              options={(["sms", "whatsapp", "email"] as OtpChannel[]).map((c) => ({
                value: c,
                label: (c === "sms" || c === "whatsapp") && !smsOk ? `${OTP_LABEL[c]} (plan ${plan.unlocks.smsWhatsapp ?? "superior"})` : OTP_LABEL[c],
                disabled: (c === "sms" || c === "whatsapp") && !smsOk,
              }))}
            />
            {show("otp") && <p className="text-xs text-danger">{show("otp")}</p>}
          </div>
        )}
        {s.role === "cc" && (
          <p className="text-xs text-muted lg:pt-6">Nu semnează: primește documentul final, sigilat, după ultima semnătură.</p>
        )}
      </div>
    </li>
  );
}

export function SignersStep({
  signers,
  settings,
  plan,
  system,
  me,
  showErrors,
  onSigners,
  onSettings,
  fieldsFor,
}: {
  signers: DraftSigner[];
  settings: DraftSettings;
  plan: PlanInfo;
  system: SystemInfo;
  me: Me;
  showErrors: boolean;
  onSigners: (fn: (list: DraftSigner[]) => DraftSigner[]) => void;
  onSettings: (patch: Partial<DraftSettings>) => void;
  fieldsFor: (key: string) => number;
}) {
  const [dragFrom, setDragFrom] = useState<number | null>(null);
  const [dragOver, setDragOver] = useState<number | null>(null);
  const [removedNote, setRemovedNote] = useState<string | null>(null);
  const max = plan.limits.signersPerEnvelope;
  const full = signers.length >= max;
  const sequential = settings.signingOrder === "sequential";
  const level = settings.signatureLevel;
  const hasMe = signers.some((s) => s.email.trim().toLowerCase() === me.email.toLowerCase());

  const update = (key: string, patch: Partial<DraftSigner>) =>
    onSigners((list) => list.map((s) => (s.key === key ? { ...s, ...patch } : s)));

  const move = (from: number, to: number) => {
    if (to < 0 || to >= signers.length || from === to) return;
    onSigners((list) => {
      const next = [...list];
      const [it] = next.splice(from, 1);
      next.splice(to, 0, it);
      return next;
    });
  };

  const add = (partial?: Partial<DraftSigner>) => {
    if (full) return;
    onSigners((list) => [...list, newSigner(partial, level)]);
    requestAnimationFrame(() => {
      const inputs = document.querySelectorAll<HTMLInputElement>("[id^='sg-'][id$='-name']");
      if (!partial?.name) inputs[inputs.length - 1]?.focus();
    });
  };

  const setLevel = (v: DraftSettings["signatureLevel"]) => {
    onSettings({ signatureLevel: v });
    if (v === "advanced") {
      onSigners((list) =>
        list.map((s) =>
          s.otpChannel
            ? s
            : { ...s, otpChannel: normalizePhone(s.phone) && normalizePhone(s.phone) !== "invalid" && plan.features.smsWhatsapp ? "sms" : "email" },
        ),
      );
    }
  };

  // canalele folosite fără furnizor configurat → mesajele rămân în outbox
  const used = new Set<"email" | "sms" | "whatsapp">();
  for (const s of signers) {
    if (s.role === "signer" && s.channel !== "link") used.add(s.channel);
    if (s.role === "cc") used.add(s.email ? "email" : "sms");
    if (s.role === "signer" && level === "advanced" && s.otpChannel) used.add(s.otpChannel);
  }
  const unconfigured = [...used].filter((c) => !system.channels[c]);

  const signingCount = signers.filter((s) => s.role === "signer").length;

  const dragProps = (i: number) =>
    sequential
      ? {
          draggable: true,
          onDragStart: (e: DragEvent) => {
            if ((e.target as HTMLElement).closest("input, select, button")) {
              e.preventDefault();
              return;
            }
            setDragFrom(i);
            e.dataTransfer.effectAllowed = "move";
          },
          onDragOver: (e: DragEvent) => {
            if (dragFrom === null) return;
            e.preventDefault();
            setDragOver(i);
          },
          onDragLeave: () => setDragOver((d) => (d === i ? null : d)),
          onDrop: (e: DragEvent) => {
            e.preventDefault();
            if (dragFrom !== null) move(dragFrom, i);
            setDragFrom(null);
            setDragOver(null);
          },
          onDragEnd: () => {
            setDragFrom(null);
            setDragOver(null);
          },
        }
      : {};

  return (
    <div className="flex flex-col gap-6">
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="flex flex-col gap-2">
          <span className="text-sm font-semibold text-muted">Ordinea semnării</span>
          <SegmentedControl
            label="Ordinea semnării"
            value={settings.signingOrder}
            onValueChange={(v) => onSettings({ signingOrder: v as DraftSettings["signingOrder"] })}
            options={[
              { value: "parallel", label: "Toți odată" },
              {
                value: "sequential",
                disabled: !plan.features.signingOrder,
                label: plan.features.signingOrder ? (
                  "Pe rând"
                ) : (
                  <>
                    Pe rând <ProBadge name={plan.unlocks.signingOrder} />
                  </>
                ),
              },
            ]}
          />
          <p className="text-xs text-muted">
            {sequential
              ? "Fiecare primește linkul după ce semnează cel dinainte. Schimbă ordinea cu ↑ ↓ sau trăgând cardul."
              : "Toți primesc linkul imediat și semnează în orice ordine."}
            {!plan.features.signingOrder && (
              <>
                {" "}
                <Link href="/app/settings/billing" className="link">
                  Semnarea pe rând e inclusă din planul {plan.unlocks.signingOrder} →
                </Link>
              </>
            )}
          </p>
        </div>
        <RadioGroup
          name="signatureLevel"
          label="Nivelul semnăturii"
          variant="cards"
          orientation="horizontal"
          value={level}
          onValueChange={(v) => setLevel(v as DraftSettings["signatureLevel"])}
          options={[
            { value: "simple", label: "Simplă", description: "Semnează din link, fără cod." },
            {
              value: "advanced",
              label: "Avansată cu OTP",
              description: "Confirmă identitatea cu un cod primit pe SMS sau email.",
              disabled: !plan.features.advancedSignature,
              aside: !plan.features.advancedSignature ? <ProBadge name={plan.unlocks.advancedSignature} /> : undefined,
            },
          ]}
        />
      </div>

      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="eyebrow">Destinatari</h2>
          <span className="num text-xs text-muted">
            {plural(signingCount, "semnatar", "semnatari")}
            {signers.length - signingCount > 0 ? ` · ${signers.length - signingCount} în copie` : ""} · maximum {max}
          </span>
        </div>

        {signers.length === 0 ? (
          <div className="rounded-lg border border-dashed border-line-strong px-5 py-8 text-center">
            <p className="text-base font-semibold">Cine semnează?</p>
            <p className="mt-1 text-sm text-muted">Adaugă cel puțin un semnatar. Fiecare primește propriul link de semnare.</p>
          </div>
        ) : (
          <ol className="flex flex-col gap-3">
            {signers.map((s, i) => (
              <SignerCard
                key={s.key}
                s={s}
                index={i}
                total={signers.length}
                sequential={sequential}
                level={level}
                plan={plan}
                showErrors={showErrors}
                dropping={dragOver === i && dragFrom !== i}
                dragProps={dragProps(i)}
                onChange={(patch) => {
                  if (patch.role === "cc" && fieldsFor(s.key) > 0) {
                    setRemovedNote(`${s.name || "Persoana"} primește doar copie: ${plural(fieldsFor(s.key), "câmpul plasat a fost eliminat", "câmpurile plasate au fost eliminate")}.`);
                  }
                  update(s.key, patch);
                }}
                onRemove={() => {
                  if (fieldsFor(s.key) > 0) {
                    setRemovedNote(`Ai eliminat ${s.name || "un semnatar"} și ${plural(fieldsFor(s.key), "câmpul lui", "câmpurile lui")}.`);
                  }
                  onSigners((list) => list.filter((x) => x.key !== s.key));
                }}
                onMove={(dir) => move(i, i + dir)}
              />
            ))}
          </ol>
        )}

        {removedNote && (
          <Message tone="info" onDismiss={() => setRemovedNote(null)}>
            {removedNote}
          </Message>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <Button onClick={() => add()} disabled={full} leading={<span aria-hidden>+</span>}>
            Adaugă semnatar
          </Button>
          {!hasMe && (
            <Button
              variant="ghost"
              disabled={full}
              onClick={() => add({ name: me.name, email: me.email, phone: me.phone ? formatPhone(me.phone) : "" })}
            >
              Adaugă-mă pe mine
            </Button>
          )}
          {full && (
            <span className="text-xs text-muted">
              Planul {plan.name} permite {max} destinatari per plic.{" "}
              {plan.id !== "pro" && plan.id !== "enterprise" && (
                <a className="link" href="/app/settings/billing">
                  Vezi planurile →
                </a>
              )}
            </span>
          )}
        </div>
      </div>

      {unconfigured.length > 0 && (
        <Message
          tone="warn"
          title={`${unconfigured.map((c) => (c === "email" ? "Emailul" : CHANNEL_LABEL[c])).join(", ")} ${unconfigured.length === 1 ? "nu este configurat" : "nu sunt configurate"} pe server`}
          action={
            <Button size="sm" href="/app/outbox">
              Mesaje trimise
            </Button>
          }
        >
          Mesajele ajung doar în Mesaje trimise, de unde le poți copia. Linkurile de semnare funcționează normal.
        </Message>
      )}
    </div>
  );
}
