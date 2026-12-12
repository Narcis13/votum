import { PLAN_ORDER, PLANS, type Plan } from "@/lib/plans";

type FeatureKey = keyof Plan["features"];

/** Primul plan (în ordinea prețului) care include funcționalitatea. */
export function minPlanName(key: FeatureKey) {
  const id = PLAN_ORDER.find((p) => PLANS[p].features[key]);
  return id ? PLANS[id].name : null;
}

/** Eticheta „din Business” / „Pro”, sau null dacă e în toate planurile. */
export function planLabel(key?: FeatureKey) {
  if (!key) return null;
  const first = PLAN_ORDER.find((p) => PLANS[p].features[key]);
  if (!first || first === PLAN_ORDER[0]) return null;
  const idx = PLAN_ORDER.indexOf(first);
  // „Pro” dacă doar Pro și Enterprise o au; altfel „din <plan>”.
  return idx >= PLAN_ORDER.indexOf("pro") ? PLANS[first].name : `din ${PLANS[first].name}`;
}

export const FEATURE_GRID: Array<{ title: string; body: string; plan?: FeatureKey; href: string }> = [
  {
    title: "Șabloane cu roluri",
    body: "Salvezi contractul o dată, cu câmpurile pe roluri. Data viitoare completezi doar numele.",
    href: "/functionalitati#sabloane",
  },
  {
    title: "Trimitere în masă",
    body: "Un șablon și o listă CSV: fiecare persoană primește documentul ei, cu datele ei.",
    plan: "bulkSend",
    href: "/functionalitati#sabloane",
  },
  {
    title: "Echipe",
    body: "Colegii văd documentele și șabloanele firmei. Nimic nu se pierde într-o căsuță de email.",
    plan: "teams",
    href: "/functionalitati#echipe",
  },
  {
    title: "Ordine de semnare",
    body: "Secvențial, când contează cine semnează primul, sau toți deodată, în paralel.",
    plan: "signingOrder",
    href: "/functionalitati#ordine",
  },
  {
    title: "Mementouri",
    body: "Cu un clic sau automat, până semnează. Nu mai suni ca să întrebi dacă a văzut emailul.",
    href: "/functionalitati#ordine",
  },
  {
    title: "Opt tipuri de câmpuri",
    body: "Semnătură, inițiale, dată, nume, text, bifă, ștampilă, atașament. Fiecare cu semnatarul lui.",
    href: "/functionalitati#editor",
  },
  {
    title: "Corectezi după trimitere",
    body: "Ai greșit un număr de telefon? Schimbi semnatarul fără să o iei de la capăt.",
    plan: "editAfterSend",
    href: "/functionalitati#ordine",
  },
  {
    title: "Refuz, anulare, expirare",
    body: "Semnatarul poate refuza cu motiv. Tu poți anula oricând. Linkurile expiră la termen.",
    href: "/functionalitati#ordine",
  },
  {
    title: "Etichete și filtre",
    body: "Găsești orice document după titlu, semnatar, status sau etichetă, în câteva secunde.",
    plan: "tags",
    href: "/functionalitati#echipe",
  },
  {
    title: "Mai multe documente, un plic",
    body: "Contractul, anexele și procesul-verbal pleacă împreună și se semnează într-o singură sesiune.",
    href: "/functionalitati#editor",
  },
  {
    title: "Persoane în copie",
    body: "Contabilul sau juristul primește documentul final, fără să fie nevoie să semneze.",
    href: "/functionalitati#ordine",
  },
  {
    title: "Autentificare în doi pași",
    body: "Cod TOTP din aplicația ta de autentificare și listă de sesiuni active, pe care le poți închide.",
    href: "/securitate#date",
  },
];
