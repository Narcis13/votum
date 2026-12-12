import type { HTMLAttributes, ReactNode } from "react";
import { cx, type Tone } from "./cx";

export type BadgeProps = Omit<HTMLAttributes<HTMLSpanElement>, "className"> & {
  tone?: Tone;
  /** false = fără uppercase (ex. contoare, nume proprii). */
  uppercase?: boolean;
  className?: string;
  children?: ReactNode;
};

const TONE: Record<Tone, string> = {
  neutral: "",
  accent: "badge-accent",
  ok: "badge-ok",
  warn: "badge-warn",
  danger: "badge-danger",
  pillar: "badge-pillar",
};

/** Pastilă mică de status. Statusul se comunică prin culoare, nu prin simboluri. */
export function Badge({ tone = "neutral", uppercase = true, className, children, ...rest }: BadgeProps) {
  return (
    <span
      className={cx("badge", TONE[tone], !uppercase && "normal-case tracking-normal", className)}
      {...rest}
    >
      {children}
    </span>
  );
}

/* ---------------------------------------------------------------- statusuri */

export type EnvelopeStatus = "draft" | "sent" | "completed" | "declined" | "voided" | "expired";
export type SignerStatus = "pending" | "notified" | "viewed" | "signed" | "declined";

type StatusMeta = { label: string; tone: Tone; description: string };

/** Sursa unică pentru etichetele și tonurile statusurilor de plic. */
export const ENVELOPE_STATUS: Record<EnvelopeStatus, StatusMeta> = {
  draft: { label: "Ciornă", tone: "neutral", description: "Nu a fost trimis încă." },
  sent: { label: "În semnare", tone: "accent", description: "Așteaptă semnăturile." },
  completed: { label: "Semnat", tone: "ok", description: "Toți semnatarii au semnat; documentul e sigilat." },
  declined: { label: "Refuzat", tone: "danger", description: "Un semnatar a refuzat să semneze." },
  voided: { label: "Anulat", tone: "neutral", description: "Anulat de expeditor." },
  expired: { label: "Expirat", tone: "warn", description: "Termenul de semnare a trecut." },
};

/** Sursa unică pentru etichetele și tonurile statusurilor de semnatar. */
export const SIGNER_STATUS: Record<SignerStatus, StatusMeta> = {
  pending: { label: "În așteptare", tone: "neutral", description: "Încă nu a primit invitația (ordine de semnare)." },
  notified: { label: "Notificat", tone: "accent", description: "A primit linkul de semnare." },
  viewed: { label: "Deschis", tone: "warn", description: "A deschis documentul, dar nu a semnat încă." },
  signed: { label: "Semnat", tone: "ok", description: "A semnat." },
  declined: { label: "Refuzat", tone: "danger", description: "A refuzat să semneze." },
};

export type StatusBadgeProps = Omit<BadgeProps, "tone" | "children"> &
  (
    | { kind: "envelope"; status: EnvelopeStatus | (string & {}) }
    | { kind: "signer"; status: SignerStatus | (string & {}) }
  );

/** Badge pentru statusul unui plic sau al unui semnatar (etichete în română). */
export function StatusBadge({ kind, status, title, ...rest }: StatusBadgeProps) {
  const map: Record<string, StatusMeta> = kind === "envelope" ? ENVELOPE_STATUS : SIGNER_STATUS;
  const meta = map[status] ?? { label: status, tone: "neutral" as Tone, description: "" };
  return (
    <Badge tone={meta.tone} title={title ?? (meta.description || undefined)} {...rest}>
      {meta.label}
    </Badge>
  );
}
