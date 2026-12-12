"use client";

import { useEffect, useState } from "react";
import { formatDateTime, formatRelative, type DateInput } from "@/lib/client/format";

export type RelativeTimeProps = {
  date: DateInput;
  className?: string;
};

/**
 * „acum 3 min”, actualizat la fiecare minut; data completă în `title`.
 * Sigur la hidratare (diferența server/browser e tolerată).
 */
export function RelativeTime({ date, className }: RelativeTimeProps) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 60000);
    return () => clearInterval(t);
  }, []);
  const d = date instanceof Date ? date : new Date(date);
  return (
    <time dateTime={d.toISOString()} title={formatDateTime(d)} className={className} suppressHydrationWarning>
      {formatRelative(d, now)}
    </time>
  );
}
