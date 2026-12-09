import Link from "next/link";

export function Logo({ className = "" }: { className?: string }) {
  return (
    <Link href="/" className={`inline-flex items-center gap-2.5 ${className}`}>
      <span className="relative flex h-8 w-8 items-center justify-center rounded-xl ink-sheen text-white shadow-[0_8px_20px_rgba(11,18,32,0.25)]">
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden>
          <path
            d="M3 11.5c2.2-4.8 5.2-7.2 10-8.5-1.8 2.4-2.4 4.4-2.2 7.2H13L8.8 14 3 11.5Z"
            fill="currentColor"
          />
        </svg>
      </span>
      <span className="font-display text-[1.35rem] leading-none tracking-tight text-ink">
        Votum
      </span>
    </Link>
  );
}
