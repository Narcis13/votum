export const MAIN_NAV = [
  { href: "/functionalitati", label: "Funcționalități" },
  { href: "/preturi", label: "Prețuri" },
  { href: "/securitate", label: "Securitate" },
  { href: "/api-semnatura-electronica", label: "API" },
  { href: "/verify", label: "Verifică un PDF" },
] as const;

export const FOOTER_NAV = [
  {
    title: "Produs",
    links: [
      { href: "/functionalitati", label: "Funcționalități" },
      { href: "/preturi", label: "Prețuri" },
      { href: "/api-semnatura-electronica", label: "API pentru dezvoltatori" },
      { href: "/verify", label: "Verifică un document" },
    ],
  },
  {
    title: "Resurse",
    links: [
      { href: "/docs", label: "Documentație" },
      { href: "/docs/ghid-semnare", label: "Ghid de semnare" },
      { href: "/docs/api", label: "Referință API" },
      { href: "/intrebari-frecvente", label: "Întrebări frecvente" },
    ],
  },
  {
    title: "Încredere",
    links: [
      { href: "/securitate", label: "Valoare juridică și securitate" },
      { href: "/confidentialitate", label: "Confidențialitate" },
      { href: "/dpa", label: "Acord de prelucrare (DPA)" },
      { href: "/cookies", label: "Cookie-uri" },
    ],
  },
  {
    title: "Companie",
    links: [
      { href: "/contact", label: "Contact" },
      { href: "/termeni", label: "Termeni și condiții" },
      { href: "/login", label: "Autentificare" },
      { href: "/signup", label: "Creează cont" },
    ],
  },
] as const;
