/**
 * Formatare în română (ora României). Funcții pure — merg și pe server, și în browser.
 * Atenție: `formatRelative` depinde de „acum”; în componente randate pe server
 * folosește <RelativeTime> din kit (se actualizează în browser, fără erori de hidratare).
 */

export const TIME_ZONE = "Europe/Bucharest";
const LOCALE = "ro-RO";

export type DateInput = Date | string | number;

function toDate(d: DateInput): Date {
  return d instanceof Date ? d : new Date(d);
}

const fmtCache = new Map<string, Intl.DateTimeFormat>();
function fmt(key: string, opts: Intl.DateTimeFormatOptions) {
  let f = fmtCache.get(key);
  if (!f) {
    f = new Intl.DateTimeFormat(LOCALE, { timeZone: TIME_ZONE, ...opts });
    fmtCache.set(key, f);
  }
  return f;
}

/** „12 dec. 2026”. Cu `{ withYear: false }` → „12 dec.”. `{ style: "long" }` → „12 decembrie 2026”. */
export function formatDate(d: DateInput, opts: { withYear?: boolean; style?: "short" | "long" } = {}): string {
  const { withYear = true, style = "short" } = opts;
  const date = toDate(d);
  if (Number.isNaN(date.getTime())) return "—";
  return fmt(`d-${withYear}-${style}`, {
    day: "numeric",
    month: style === "long" ? "long" : "short",
    ...(withYear ? { year: "numeric" } : {}),
  }).format(date);
}

/** „14:05”. */
export function formatTime(d: DateInput): string {
  const date = toDate(d);
  if (Number.isNaN(date.getTime())) return "—";
  return fmt("t", { hour: "2-digit", minute: "2-digit", hour12: false }).format(date);
}

/** „12 dec. 2026, 14:05”. */
export function formatDateTime(d: DateInput, opts: { withYear?: boolean; seconds?: boolean } = {}): string {
  const date = toDate(d);
  if (Number.isNaN(date.getTime())) return "—";
  const time = opts.seconds
    ? fmt("ts", { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false }).format(date)
    : formatTime(date);
  return `${formatDate(date, { withYear: opts.withYear })}, ${time}`;
}

/** Cheie de zi calendaristică în ora României („2026-12-12”). */
function dayKey(date: Date) {
  return fmt("key", { year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
}

/**
 * „chiar acum”, „acum 3 min”, „acum 2 ore”, „ieri, 14:05”, „acum 4 zile”, apoi data.
 * Viitor: „în 5 min”, „în 3 ore”, „mâine, 09:00”, „în 9 zile”.
 */
export function formatRelative(d: DateInput, now: DateInput = Date.now()): string {
  const date = toDate(d);
  const ref = toDate(now);
  if (Number.isNaN(date.getTime())) return "—";
  const diff = date.getTime() - ref.getTime();
  const abs = Math.abs(diff);
  const future = diff > 0;
  const min = Math.round(abs / 60000);
  const hours = Math.round(abs / 3600000);

  if (abs < 45000) return future ? "în câteva secunde" : "chiar acum";
  if (min < 60) return future ? `în ${Math.max(1, min)} min` : `acum ${Math.max(1, min)} min`;

  const yesterday = new Date(ref.getTime() - 86400000);
  const tomorrow = new Date(ref.getTime() + 86400000);
  if (!future && dayKey(date) === dayKey(yesterday) && hours >= 6) return `ieri, ${formatTime(date)}`;
  if (future && dayKey(date) === dayKey(tomorrow) && hours >= 6) return `mâine, ${formatTime(date)}`;
  if (hours < 24) return future ? `în ${plural(hours, "oră", "ore")}` : `acum ${plural(hours, "oră", "ore")}`;

  const days = Math.round(abs / 86400000);
  if (days < 7) return future ? `în ${plural(days, "zi", "zile")}` : `acum ${plural(days, "zi", "zile")}`;
  if (future && days <= 60) return `în ${plural(days, "zi", "zile")}`;
  const sameYear = dayKey(date).slice(0, 4) === dayKey(ref).slice(0, 4);
  return formatDate(date, { withYear: !sameYear });
}

/**
 * Pluralul românesc cu „de”: 1 document · 2 documente · 19 documente · 20 de documente
 * · 101 documente · 120 de documente. Fără număr: `plural(n, …, { withCount: false })`.
 */
export function plural(
  count: number,
  one: string,
  many: string,
  opts: { withCount?: boolean } = {},
): string {
  const { withCount = true } = opts;
  const n = Math.abs(count);
  const word = n === 1 ? one : many;
  if (!withCount) return word;
  const needsDe = Number.isInteger(n) && n !== 0 && (n % 100 === 0 || n % 100 >= 20);
  return `${formatNumber(count)} ${needsDe ? "de " : ""}${word}`;
}

/** „1.234” / „12,5”. */
export function formatNumber(n: number, maxFractionDigits = 2): string {
  return new Intl.NumberFormat(LOCALE, { maximumFractionDigits: maxFractionDigits }).format(n);
}

/** „840 B”, „12 KB”, „1,4 MB”, „2,1 GB”. */
export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return "—";
  if (bytes < 1024) return `${bytes} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let v = bytes / 1024;
  let u = 0;
  while (v >= 1024 && u < units.length - 1) {
    v /= 1024;
    u++;
  }
  return `${formatNumber(v, v < 10 ? 1 : 0)} ${units[u]}`;
}

/** „39 RON”, „0,80 RON”, „1.248,50 RON”. `{ perMonth: true }` → „39 RON / lună”. */
export function formatRon(amount: number, opts: { decimals?: 0 | 2; perMonth?: boolean } = {}): string {
  const decimals = opts.decimals ?? (Number.isInteger(amount) ? 0 : 2);
  const s = new Intl.NumberFormat(LOCALE, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(amount);
  return `${s} RON${opts.perMonth ? " / lună" : ""}`;
}

/** Zile rămase până la o dată (rotunjit în sus; 0 dacă a trecut). */
export function daysUntil(d: DateInput, now: DateInput = Date.now()): number {
  return Math.max(0, Math.ceil((toDate(d).getTime() - toDate(now).getTime()) / 86400000));
}
