import Link from "next/link";

/**
 * Marca DeAcord: două forme separate care, împreună, închid o bifă —
 * două părți, un acord. Albastrul accent pe pătratul închis rotunjit.
 * Geometria e sursa unică și pentru favicon / icon.svg / apple-icon.
 */
export const MARK_PATHS = {
  short: "M17 30.5 L23.5 37",
  long: "M30 42.5 L47 21.5",
  strokeWidth: 8,
} as const;

export type LogoMarkProps = {
  /** Latura în px (implicit 24). */
  size?: number;
  /** Fără pătratul de fundal (marca pe o suprafață proprie). */
  bare?: boolean;
  className?: string;
  /** Text accesibil; implicit decorativ (aria-hidden). */
  title?: string;
};

export function LogoMark({ size = 24, bare, className, title }: LogoMarkProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      className={className}
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      focusable="false"
    >
      {!bare && <rect width="64" height="64" rx="15" fill="var(--bg-hover, #1d222b)" />}
      <path
        d={MARK_PATHS.short}
        stroke="var(--accent, #4f8cff)"
        strokeWidth={MARK_PATHS.strokeWidth}
        strokeLinecap="round"
      />
      <path
        d={MARK_PATHS.long}
        stroke="var(--accent, #4f8cff)"
        strokeWidth={MARK_PATHS.strokeWidth}
        strokeLinecap="round"
      />
    </svg>
  );
}

const SIZES = {
  sm: { mark: 20, text: "text-[15px]", gap: "gap-1.5" },
  md: { mark: 24, text: "text-[18px]", gap: "gap-2" },
  lg: { mark: 32, text: "text-[24px]", gap: "gap-2.5" },
} as const;

export type LogoProps = {
  /** sm (rail, bare de sus) · md (implicit) · lg (pagini de autentificare, 404). */
  size?: keyof typeof SIZES;
  /** Destinația linkului; `null` = fără link. Implicit "/". */
  href?: string | null;
  /** Doar marca, fără wordmark. */
  markOnly?: boolean;
  className?: string;
};

/** Marca + wordmark-ul „deacord” (minuscule, Inter ExtraBold). */
export function Logo({ size = "md", href = "/", markOnly, className = "" }: LogoProps) {
  const s = SIZES[size];
  const inner = (
    <>
      <LogoMark size={s.mark} />
      {!markOnly && (
        <span className={`${s.text} font-extrabold leading-none tracking-[-0.03em] text-text`}>deacord</span>
      )}
    </>
  );
  const cls = `inline-flex flex-none items-center ${s.gap} rounded-md ${className}`;
  if (href === null) {
    return (
      <span className={cls} aria-label="DeAcord" role="img">
        {inner}
      </span>
    );
  }
  return (
    <Link href={href} className={cls} aria-label="DeAcord">
      {inner}
    </Link>
  );
}
