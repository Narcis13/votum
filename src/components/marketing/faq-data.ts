import { API_OVERAGE_RON, maxYearlySavingsPct, PLANS, TRIAL_DAYS, fmt } from "./pricing-data";

export type Faq = { q: string; a: string[]; link?: { href: string; label: string } };
export type FaqGroup = { id: string; title: string; items: Faq[] };

const pro = PLANS.pro;

export const FAQ_GROUPS: FaqGroup[] = [
  {
    id: "juridic",
    title: "Valoare juridică",
    items: [
      {
        q: "Au valoare juridică documentele semnate cu DeAcord?",
        a: [
          "Da. Regulamentul eIDAS (UE) 910/2014 spune că unei semnături electronice nu i se poate refuza efectul juridic sau admisibilitatea ca probă doar pentru că e electronică. Legea 214/2024 aplică această regulă în România și stabilește când semnătura electronică are aceeași valoare ca semnătura olografă.",
          "Documentul semnat în DeAcord poate fi folosit ca probă: are sigiliu electronic PAdES, certificat de audit și jurnalul complet al semnării. Cât cântărește într-o dispută concretă decide, ca pentru orice probă, instanța.",
        ],
        link: { href: "/securitate", label: "Citește explicația completă" },
      },
      {
        q: "Care e diferența dintre semnătura simplă și cea avansată?",
        a: [
          "Semnătura simplă: semnatarul deschide linkul personal, își exprimă acordul și semnează desenând, scriind sau încărcând o imagine a semnăturii. Potrivită pentru majoritatea documentelor comerciale de zi cu zi.",
          "Semnătura avansată adaugă confirmarea identității printr-un cod unic (OTP) trimis prin SMS, WhatsApp sau email, legat de semnătură în dovezi. Folosește-o pentru documente cu miză mai mare. Este disponibilă în planul Pro.",
        ],
      },
      {
        q: "Pentru ce documente nu este potrivit DeAcord?",
        a: [
          "Pentru actele care cer formă autentică (notarială), cum sunt vânzarea unui teren sau a unei locuințe, și pentru documentele pentru care legea sau instituția destinatară cere semnătură electronică calificată (QES). DeAcord nu emite semnături calificate.",
          "Dacă nu ești sigur, întreabă instituția sau partenerul căruia îi trimiți documentul ce tip de semnătură acceptă.",
        ],
      },
      {
        q: "Cum dovedesc, peste ani, că documentul nu a fost modificat?",
        a: [
          "Documentul final poartă un sigiliu electronic PAdES care acoperă tot fișierul. Orice modificare ulterioară îl invalidează și se vede imediat în Adobe Acrobat Reader sau pe pagina de verificare DeAcord.",
          "Dovezile (semnatari, ore, IP-uri, jurnal înlănțuit) sunt atașate în PDF, deci verificarea funcționează și fără contul tău, chiar și fără internet.",
        ],
        link: { href: "/verify", label: "Verifică un document" },
      },
    ],
  },
  {
    id: "semnare",
    title: "Trimitere și semnare",
    items: [
      {
        q: "Semnatarii au nevoie de cont sau de o aplicație?",
        a: [
          "Nu. Primesc un link personal pe email, SMS sau WhatsApp, deschid documentul în browser, pe telefon sau pe calculator, și semnează. Semnatarii nu plătesc nimic.",
        ],
      },
      {
        q: "Ce fișiere pot trimite la semnat?",
        a: [
          "PDF, imagini și documente Word sau Excel, pe care le convertim automat în PDF înainte de trimitere. Un plic poate conține mai multe documente, în funcție de plan.",
        ],
      },
      {
        q: "Ce se întâmplă dacă un semnatar refuză sau greșesc un destinatar?",
        a: [
          "Semnatarul poate refuza și scrie motivul; primești notificare imediat. Poți corecta destinatarii după trimitere (în planul Pro), poți anula plicul sau îl poți retrimite. Toate acțiunile apar în jurnalul de audit.",
        ],
      },
      {
        q: "Pot integra DeAcord în aplicația mea?",
        a: [
          `Da, prin API-ul REST și webhooks, incluse în planul Pro (${fmt(pro.limits.apiSendsIncluded)} trimiteri pe lună incluse, apoi ${fmt(API_OVERAGE_RON)} lei per trimitere). Ai chei de test, specificație OpenAPI și semnare încorporată în aplicația ta.`,
        ],
        link: { href: "/api-semnatura-electronica", label: "Vezi API-ul" },
      },
    ],
  },
  {
    id: "preturi",
    title: "Prețuri și facturare",
    items: [
      {
        q: "Cine plătește: eu sau semnatarii?",
        a: [
          "Plătești doar pentru persoanele din firma ta care trimit documente. Semnatarii nu au cont și nu plătesc, indiferent câți sunt.",
        ],
      },
      {
        q: "Pot încerca înainte să plătesc?",
        a: [
          `Da. Ai ${TRIAL_DAYS} zile de Pro gratuit, fără card. Dacă trimiți rar, planul Personal rămâne gratuit.`,
        ],
      },
      {
        q: "Cât economisesc la plata anuală?",
        a: [
          `Până la ${maxYearlySavingsPct()}% față de plata lunară. Toate prețurile de pe site sunt în lei, fără TVA.`,
        ],
        link: { href: "/preturi", label: "Compară planurile" },
      },
    ],
  },
  {
    id: "securitate",
    title: "Date și securitate",
    items: [
      {
        q: "Unde sunt stocate documentele mele?",
        a: [
          "În Uniunea Europeană. Datele circulă criptat (HTTPS), accesul în cont poate fi protejat cu autentificare în doi pași, iar documentele organizației tale sunt vizibile doar membrilor ei.",
        ],
        link: { href: "/securitate", label: "Detalii despre securitate" },
      },
      {
        q: "Cine răspunde de datele personale din documente?",
        a: [
          "Firma ta este operatorul datelor, iar DeAcord le prelucrează în numele ei, ca persoană împuternicită, conform GDPR. Relația e descrisă în acordul de prelucrare a datelor (DPA).",
        ],
        link: { href: "/dpa", label: "Citește DPA" },
      },
      {
        q: "Pot cere ștergerea documentelor și a contului?",
        a: [
          "Da. La cererea ta ștergem contul, documentele și datele asociate, cu excepția celor pe care legea ne obligă să le păstrăm (de exemplu, facturile). Înainte, poți descărca PDF-urile semnate: rămân verificabile și fără DeAcord.",
        ],
      },
    ],
  },
];

/** Selecția de pe prima pagină. */
export const HOME_FAQ: Faq[] = [
  FAQ_GROUPS[0].items[0],
  FAQ_GROUPS[1].items[0],
  FAQ_GROUPS[0].items[1],
  FAQ_GROUPS[0].items[2],
  FAQ_GROUPS[0].items[3],
  FAQ_GROUPS[2].items[0],
  FAQ_GROUPS[2].items[1],
  FAQ_GROUPS[3].items[0],
];

export function faqJsonLd(items: Faq[]) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map((f) => ({
      "@type": "Question",
      name: f.q,
      acceptedAnswer: { "@type": "Answer", text: f.a.join("\n\n") },
    })),
  };
}
