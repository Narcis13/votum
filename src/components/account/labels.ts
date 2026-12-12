/** Etichete în română pentru valorile din API-ul de cont. */
import type { Tone } from "@/components/ui";

export const MESSAGE_KIND: Record<string, string> = {
  invite: "Invitație la semnare",
  reminder: "Reamintire",
  otp: "Cod de verificare",
  completed: "Document semnat",
  declined: "Refuz",
  voided: "Anulare",
  team_invite: "Invitație în echipă",
  password_reset: "Resetare parolă",
  email_verify: "Confirmare email",
  other: "Altele",
};

export const CHANNEL_LABEL: Record<string, string> = {
  email: "Email",
  sms: "SMS",
  whatsapp: "WhatsApp",
  link: "Link",
};

export const MESSAGE_STATUS: Record<string, { label: string; tone: Tone; description: string }> = {
  sent: { label: "Trimis", tone: "ok", description: "Predat furnizorului (SMTP / SMS)." },
  logged: {
    label: "Înregistrat",
    tone: "neutral",
    description: "Niciun furnizor configurat pentru acest canal: mesajul a fost doar înregistrat aici.",
  },
  failed: { label: "Eșuat", tone: "danger", description: "Furnizorul a refuzat mesajul." },
};

export const WEBHOOK_EVENT_LABEL: Record<string, string> = {
  "envelope.sent": "Plic trimis la semnat",
  "envelope.viewed": "Document deschis de un semnatar",
  "envelope.signed": "Un semnatar a semnat",
  "envelope.declined": "Un semnatar a refuzat",
  "envelope.completed": "Toți au semnat, document sigilat",
  "envelope.voided": "Plic anulat",
  "envelope.expired": "Plic expirat",
  ping: "Livrare de test",
};

export const DELIVERY_STATUS: Record<string, { label: string; tone: Tone }> = {
  delivered: { label: "Livrat", tone: "ok" },
  pending: { label: "Reîncercare", tone: "warn" },
  failed: { label: "Eșuat", tone: "danger" },
};

/** „Chrome pe macOS”, „Safari pe iPhone”, „curl”. */
export function describeUserAgent(ua: string | null | undefined): { browser: string; os: string | null; label: string } {
  if (!ua) return { browser: "Dispozitiv necunoscut", os: null, label: "Dispozitiv necunoscut" };
  let browser = "Browser necunoscut";
  if (/^curl\//i.test(ua)) browser = "curl";
  else if (/HeadlessChrome/i.test(ua)) browser = "Chrome (automatizat)";
  else if (/Edg(e|A|iOS)?\//.test(ua)) browser = "Edge";
  else if (/OPR\/|Opera/.test(ua)) browser = "Opera";
  else if (/SamsungBrowser/.test(ua)) browser = "Samsung Internet";
  else if (/Firefox\/|FxiOS/.test(ua)) browser = "Firefox";
  else if (/Chrome\/|CriOS/.test(ua)) browser = "Chrome";
  else if (/Safari\//.test(ua) && /Version\//.test(ua)) browser = "Safari";
  else if (/node|undici/i.test(ua)) browser = "Node.js";

  let os: string | null = null;
  if (/iPhone/.test(ua)) os = "iPhone";
  else if (/iPad/.test(ua)) os = "iPad";
  else if (/Android/.test(ua)) os = "Android";
  else if (/Windows/.test(ua)) os = "Windows";
  else if (/Mac OS X|Macintosh/.test(ua)) os = "macOS";
  else if (/CrOS/.test(ua)) os = "ChromeOS";
  else if (/Linux/.test(ua)) os = "Linux";

  return { browser, os, label: os ? `${browser} pe ${os}` : browser };
}
