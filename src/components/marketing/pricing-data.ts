/**
 * Tot ce afișează site-ul despre prețuri e derivat din src/lib/plans.ts.
 * Nu scrie cifre aici: schimbă planurile acolo și site-ul se actualizează.
 */
import { API_OVERAGE_RON, PLAN_ORDER, PLANS, TRIAL_DAYS, type Plan, type PlanId } from "@/lib/plans";

export { API_OVERAGE_RON, PLAN_ORDER, PLANS, TRIAL_DAYS };
export type { Plan, PlanId };

export const HIGHLIGHT_PLAN: PlanId = "pro";

const nf = new Intl.NumberFormat("ro-RO", { maximumFractionDigits: 2 });
const nf0 = new Intl.NumberFormat("ro-RO", { maximumFractionDigits: 0 });

export function fmt(n: number, decimals = true) {
  return (decimals ? nf : nf0).format(n);
}
export function fmtRon(n: number) {
  return `${fmt(n)} lei`;
}

export function yearlyTotal(plan: Plan) {
  return plan.priceYearly == null ? null : plan.priceYearly * 12;
}

/** Economia procentuală a plății anuale față de cea lunară (rotunjită). */
export function yearlySavingsPct(plan: Plan) {
  if (!plan.priceMonthly || plan.priceYearly == null) return 0;
  return Math.round((1 - plan.priceYearly / plan.priceMonthly) * 100);
}

export function maxYearlySavingsPct() {
  return Math.max(...PLAN_ORDER.map((id) => yearlySavingsPct(PLANS[id])));
}

export function signupHref(plan: Plan) {
  if (plan.id === "enterprise") return "/contact?subiect=enterprise";
  if (plan.id === "personal") return "/signup";
  return `/signup?plan=${plan.id}`;
}

export function ctaLabel(plan: Plan) {
  if (plan.id === "enterprise") return "Cere o ofertă";
  if (plan.id === "personal") return "Creează cont gratuit";
  return `Încearcă ${TRIAL_DAYS} zile gratuit`;
}

/** Punctele scurte de pe cardul fiecărui plan, din limite și funcționalități. */
export function planHighlights(plan: Plan): string[] {
  const l = plan.limits;
  const f = plan.features;
  const out: string[] = [];
  out.push(l.envelopesPerMonth == null ? "Documente nelimitate" : `${l.envelopesPerMonth} plicuri pe lună`);
  out.push(`Până la ${l.signersPerEnvelope} semnatari și ${l.documentsPerEnvelope} ${l.documentsPerEnvelope === 1 ? "document" : "documente"} per plic`);
  out.push(l.templates == null ? "Șabloane nelimitate" : `${l.templates} ${l.templates === 1 ? "șablon" : "șabloane"}`);
  out.push(f.smsWhatsapp ? "Email, SMS și WhatsApp" : "Trimitere pe email");
  if (f.advancedSignature) out.push("Semnătură avansată cu OTP");
  if (f.signingOrder && !f.advancedSignature) out.push("Ordine de semnare");
  if (f.teams) out.push("Echipe și trimitere în masă");
  if (f.api) out.push(`API și webhooks · ${fmt(l.apiSendsIncluded)} trimiteri incluse`);
  if (f.branding) out.push("Branding propriu");
  out.push("Sigiliu PAdES și certificat de audit");
  return out;
}

export type CompareValue = boolean | string;
export type CompareRow = { label: string; hint?: string; value: (p: Plan) => CompareValue };
export type CompareGroup = { title: string; rows: CompareRow[] };

const unlimited = (n: number | null, unit = "") => (n == null ? "Nelimitate" : `${fmt(n)}${unit}`);

export const COMPARE_GROUPS: CompareGroup[] = [
  {
    title: "Trimitere",
    rows: [
      { label: "Plicuri trimise pe lună", value: (p) => unlimited(p.limits.envelopesPerMonth) },
      { label: "Documente într-un plic", value: (p) => fmt(p.limits.documentsPerEnvelope) },
      { label: "Semnatari într-un plic", value: (p) => fmt(p.limits.signersPerEnvelope) },
      { label: "Dimensiune maximă fișier", value: (p) => `${fmt(p.limits.maxFileMb)} MB` },
      { label: "Șabloane", value: (p) => unlimited(p.limits.templates) },
      { label: "Trimitere pe email", value: () => true },
      { label: "Trimitere prin SMS și WhatsApp", value: (p) => p.features.smsWhatsapp },
      { label: "Ordine de semnare", hint: "secvențială sau în paralel", value: (p) => p.features.signingOrder },
      { label: "Trimitere în masă", hint: "dintr-un șablon și o listă CSV", value: (p) => p.features.bulkSend },
      { label: "Editare semnatari după trimitere", value: (p) => p.features.editAfterSend },
    ],
  },
  {
    title: "Semnătură și dovezi",
    rows: [
      { label: "Semnătură electronică simplă", value: () => true },
      { label: "Semnătură avansată cu OTP", hint: "cod prin SMS, WhatsApp sau email", value: (p) => p.features.advancedSignature },
      { label: "Sigiliu PAdES pe documentul final", value: () => true },
      { label: "Certificat de audit și jurnal înlănțuit", value: () => true },
      { label: "Verificare offline a documentelor", value: () => true },
    ],
  },
  {
    title: "Organizare",
    rows: [
      { label: "Etichete, căutare și filtre", value: (p) => p.features.tags },
      { label: "Echipe cu documente și șabloane comune", value: (p) => p.features.teams },
      { label: "Branding propriu", value: (p) => p.features.branding },
    ],
  },
  {
    title: "Integrare",
    rows: [
      { label: "API REST", value: (p) => p.features.api },
      { label: "Webhooks semnate", value: (p) => p.features.webhooks },
      {
        label: "Trimiteri API incluse pe lună",
        hint: `apoi ${fmt(API_OVERAGE_RON)} lei / trimitere`,
        value: (p) => (p.limits.apiSendsIncluded > 0 ? fmt(p.limits.apiSendsIncluded) : false),
      },
    ],
  },
  {
    title: "Cont și suport",
    rows: [
      { label: "Autentificare în doi pași (TOTP)", value: () => true },
      { label: "Date stocate în UE", value: () => true },
      { label: "Suport prioritar", value: (p) => p.features.prioritySupport },
    ],
  },
];

/** Planul cel mai ieftin care acoperă un volum dat (pentru calculator). */
export function cheapestPlanFor(docsPerMonth: number, senders: number): Plan {
  for (const id of PLAN_ORDER) {
    const p = PLANS[id];
    if (p.priceYearly == null) continue;
    const fitsVolume = p.limits.envelopesPerMonth == null || docsPerMonth <= p.limits.envelopesPerMonth;
    // Planul gratuit e pentru un singur utilizator.
    const fitsUsers = p.priceYearly > 0 || senders <= 1;
    if (fitsVolume && fitsUsers) return p;
  }
  return PLANS.business;
}
