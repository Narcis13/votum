/** Formatări comune (certificat, notificări, API). Fără dependențe de DB. */

export const TIME_ZONE = "Europe/Bucharest";

/** „12.03.2026” în ora României. */
export function formatDateRo(date: Date) {
  return new Intl.DateTimeFormat("ro-RO", {
    timeZone: TIME_ZONE,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(date);
}

/** „12.03.2026, 14:05:09” în ora României. */
export function formatDateTimeRo(date: Date) {
  return new Intl.DateTimeFormat("ro-RO", {
    timeZone: TIME_ZONE,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).format(date);
}

/** „2026-03-12 12:05:09 UTC” */
export function formatUtc(date: Date) {
  return `${date.toISOString().slice(0, 19).replace("T", " ")} UTC`;
}

/** Ambele: „12.03.2026, 14:05:09 (ora României) · 2026-03-12 12:05:09 UTC” */
export function formatBoth(date: Date) {
  return `${formatDateTimeRo(date)} (ora României) · ${formatUtc(date)}`;
}

/** Începutul lunii curente în ora României (pentru limite lunare). */
export function startOfMonthBucharest(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "2-digit",
  }).formatToParts(now);
  const y = Number(parts.find((p) => p.type === "year")!.value);
  const m = Number(parts.find((p) => p.type === "month")!.value);
  // Miezul nopții local = UTC minus offset-ul (2 sau 3 ore). Încercăm ambele.
  for (const offsetHours of [2, 3]) {
    const candidate = new Date(Date.UTC(y, m - 1, 1, -offsetHours, 0, 0));
    const check = new Intl.DateTimeFormat("en-CA", {
      timeZone: TIME_ZONE,
      day: "2-digit",
      hour: "2-digit",
      hour12: false,
    }).formatToParts(candidate);
    const day = check.find((p) => p.type === "day")!.value;
    const hour = check.find((p) => p.type === "hour")!.value;
    if (day === "01" && (hour === "00" || hour === "24")) return candidate;
  }
  return new Date(Date.UTC(y, m - 1, 1));
}

/** Rezumat lizibil al User-Agent-ului: „Chrome 131 · Windows”. */
export function summarizeUserAgent(ua: string | null | undefined): string {
  if (!ua) return "necunoscut";
  const browser =
    match(ua, /Edg(?:e|A|iOS)?\/(\d+)/, "Edge") ??
    match(ua, /OPR\/(\d+)/, "Opera") ??
    match(ua, /SamsungBrowser\/(\d+)/, "Samsung Internet") ??
    match(ua, /Firefox\/(\d+)/, "Firefox") ??
    match(ua, /FxiOS\/(\d+)/, "Firefox") ??
    match(ua, /CriOS\/(\d+)/, "Chrome") ??
    match(ua, /Chrome\/(\d+)/, "Chrome") ??
    match(ua, /Version\/(\d+)[\d.]* .*Safari\//, "Safari") ??
    match(ua, /curl\/([\d.]+)/, "curl") ??
    null;
  const os = /iPhone|iPad|iPod/.test(ua)
    ? "iOS"
    : /Android/.test(ua)
      ? "Android"
      : /Windows/.test(ua)
        ? "Windows"
        : /Mac OS X|Macintosh/.test(ua)
          ? "macOS"
          : /Linux/.test(ua)
            ? "Linux"
            : null;
  const device = /Mobile|iPhone|Android.*Mobile/.test(ua) ? "mobil" : /iPad|Tablet/.test(ua) ? "tabletă" : null;
  const parts = [browser ?? ua.slice(0, 40), os, device].filter(Boolean);
  return parts.join(" · ");
}

function match(ua: string, re: RegExp, name: string) {
  const m = ua.match(re);
  return m ? `${name} ${m[1]}` : null;
}

/** „+40 7•• ••• 456” / „a•••@e•••.ro” */
export function maskDestination(value: string | null | undefined): string {
  if (!value) return "";
  if (value.includes("@")) {
    const [user, domain] = value.split("@");
    const dot = domain.lastIndexOf(".");
    const host = dot > 0 ? domain.slice(0, dot) : domain;
    const tld = dot > 0 ? domain.slice(dot) : "";
    return `${user.slice(0, 1)}•••@${host.slice(0, 1)}•••${tld}`;
  }
  const digits = value.replace(/[^\d+]/g, "");
  if (digits.length < 6) return "•••";
  const prefix = digits.startsWith("+40") ? "+40 " + digits.slice(3, 4) : digits.slice(0, 4);
  return `${prefix}•• ••• ${digits.slice(-3)}`;
}

export const SIGNATURE_LEVEL_LABEL: Record<string, string> = {
  simple: "Semnătură electronică simplă",
  advanced: "Semnătură electronică avansată, cu confirmare prin cod OTP",
};

export const CHANNEL_LABEL: Record<string, string> = {
  email: "email",
  sms: "SMS",
  whatsapp: "WhatsApp",
  link: "link direct (fără mesaj trimis)",
};

export const METHOD_LABEL: Record<string, string> = {
  drawn: "desenată",
  typed: "tastată",
  uploaded: "imagine încărcată",
};

/** Etichete în română pentru evenimentele din jurnalul de audit. */
export const AUDIT_LABELS: Record<string, string> = {
  "envelope.created": "Plic creat",
  "envelope.updated": "Plic modificat",
  "envelope.sent": "Plic trimis",
  "envelope.duplicated": "Plic duplicat",
  "envelope.voided": "Plic anulat",
  "envelope.expired": "Plic expirat",
  "envelope.declined": "Plic refuzat",
  "envelope.completed": "Plic finalizat și sigilat",
  "envelope.downloaded": "Document final descărcat",
  "envelope.reminded": "Reamintire trimisă",
  "document.added": "Document adăugat",
  "document.removed": "Document eliminat",
  "fields.updated": "Câmpuri actualizate",
  "signer.notified": "Invitație de semnare",
  "signer.reminded": "Reamintire trimisă",
  "signer.viewed": "Document deschis",
  "signer.signed": "Semnat",
  "signer.declined": "Semnare refuzată",
  "signer.updated": "Semnatar modificat",
  "signer.added": "Semnatar adăugat",
  "signer.removed": "Semnatar eliminat",
  "signer.link_resent": "Link retrimis",
  "signer.attachment_uploaded": "Anexă încărcată",
  "signer.downloaded": "Document final descărcat de semnatar",
  "otp.sent": "Cod OTP trimis",
  "otp.verified": "Cod OTP confirmat",
  "otp.failed": "Cod OTP greșit",
};

export function auditLabel(event: string) {
  return AUDIT_LABELS[event] ?? event;
}
