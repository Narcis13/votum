/** Etichete, culori de parte și utilitare comune (client + server, fără dependențe). */
import type { Channel, FieldType, OtpChannel } from "./types";

export const CHANNEL_LABEL: Record<Channel, string> = {
  email: "Email",
  sms: "SMS",
  whatsapp: "WhatsApp",
  link: "Doar link",
};

export const CHANNEL_HINT: Record<Channel, string> = {
  email: "Primește linkul pe email.",
  sms: "Primește linkul prin SMS.",
  whatsapp: "Primește linkul pe WhatsApp.",
  link: "Nu trimitem nimic: copiezi tu linkul și i-l dai.",
};

export const OTP_LABEL: Record<OtpChannel, string> = { sms: "SMS", whatsapp: "WhatsApp", email: "Email" };

export const ROLE_LABEL = { signer: "Semnatar", cc: "Primește copie" } as const;

export type FieldMeta = {
  label: string;
  /** Explicație scurtă în paletă. */
  hint: string;
  /** Mărimea implicită, în puncte PDF (1/72 inch). */
  w: number;
  h: number;
  /** Mărimea minimă, în puncte. */
  minW: number;
  minH: number;
  /** Raport fix (checkbox). */
  square?: boolean;
};

export const FIELD_META: Record<FieldType, FieldMeta> = {
  signature: { label: "Semnătură", hint: "Semnătura desenată sau tastată", w: 168, h: 48, minW: 72, minH: 24 },
  initials: { label: "Inițiale", hint: "Inițialele, de obicei pe fiecare pagină", w: 64, h: 36, minW: 32, minH: 20 },
  date: { label: "Data", hint: "Completată automat la semnare", w: 96, h: 22, minW: 48, minH: 14 },
  name: { label: "Nume", hint: "Numele complet al semnatarului", w: 156, h: 22, minW: 56, minH: 14 },
  text: { label: "Text", hint: "Câmp liber completat de semnatar", w: 168, h: 22, minW: 32, minH: 14 },
  checkbox: { label: "Bifă", hint: "Acord sau opțiune de bifat", w: 16, h: 16, minW: 10, minH: 10, square: true },
  stamp: { label: "Ștampilă", hint: "Imaginea ștampilei firmei", w: 96, h: 96, minW: 40, minH: 40 },
  attachment: { label: "Anexă", hint: "Semnatarul încarcă un fișier", w: 156, h: 28, minW: 64, minH: 18 },
};

export const FIELD_ORDER: FieldType[] = ["signature", "initials", "date", "name", "text", "checkbox", "stamp", "attachment"];

/* -------------------------------------------------------- culori de parte */

/**
 * Fiecare parte (semnatar / rol) primește una dintre nuanțele semantice ale
 * sistemului, folosită doar ca umplere tentată pe hârtie; identificarea reală
 * e prin inițiale / nume pe câmp.
 */
export type Hue = "accent" | "pillar" | "ok" | "warn";
export const HUES: Hue[] = ["accent", "pillar", "ok", "warn"];

export const HUE_VAR: Record<Hue, string> = {
  accent: "var(--accent)",
  pillar: "var(--pillar)",
  ok: "var(--ok)",
  warn: "var(--warn)",
};

export function hueFor(index: number): Hue {
  return HUES[((index % HUES.length) + HUES.length) % HUES.length];
}

/* ------------------------------------------------------------- contacte */

/** Normalizare telefon (oglinda celei de pe server): 07… → +407…; „invalid” dacă nu se potrivește. */
export function normalizePhone(raw: string | null | undefined): string | null | "invalid" {
  if (raw == null) return null;
  let p = String(raw).trim();
  if (!p) return null;
  p = p.replace(/[\s\-().\/]/g, "");
  if (p.startsWith("00")) p = "+" + p.slice(2);
  if (/^0\d{9}$/.test(p)) p = "+40" + p.slice(1);
  else if (/^40\d{9}$/.test(p)) p = "+" + p;
  if (!/^\+[1-9]\d{7,14}$/.test(p)) return "invalid";
  return p;
}

/** „+40 722 123 456” pentru numerele românești, altfel E.164 neschimbat. */
export function formatPhone(e164: string): string {
  const m = /^\+40(\d{3})(\d{3})(\d{3})$/.exec(e164);
  return m ? `+40 ${m[1]} ${m[2]} ${m[3]}` : e164;
}

export function isEmail(v: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim());
}

/** Durată în ore → „45 min”, „3,4 ore”, „2,1 zile”. */
export function formatHours(hours: number | null | undefined): string {
  if (hours == null || !Number.isFinite(hours)) return "—";
  if (hours < 1) return `${Math.max(1, Math.round(hours * 60))} min`;
  const fmt = (n: number) => new Intl.NumberFormat("ro-RO", { maximumFractionDigits: 1 }).format(n);
  if (hours < 48) return `${fmt(hours)} ${hours === 1 ? "oră" : "ore"}`;
  return `${fmt(hours / 24)} zile`;
}

/** Numele fișierului fără extensie, curățat pentru titlu. */
export function titleFromFileName(name: string) {
  return name
    .replace(/\.[a-z0-9]{2,5}$/i, "")
    .replace(/[_]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 200);
}

export function contactLine(s: { email?: string | null; phone?: string | null }) {
  return [s.email, s.phone ? formatPhone(s.phone) : null].filter(Boolean).join(" · ");
}
