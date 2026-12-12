/**
 * Datele firmei care operează DeAcord — SURSA UNICĂ pentru site, pagini
 * legale, JSON-LD și formularul de contact.
 *
 * DE COMPLETAT de proprietar: toate valorile care încep cu „[DE COMPLETAT]”.
 * Cât timp rămân placeholder, paginile le afișează ca atare (vizibil), ca să
 * nu publicăm din greșeală date inventate. `isPlaceholder()` le detectează.
 */

export const PLACEHOLDER_PREFIX = "[DE COMPLETAT]";

export const company = {
  /** Numele comercial al produsului. */
  brand: "DeAcord",
  /** Domeniul public. */
  domain: "deacord.eu",
  siteUrl: "https://deacord.eu",

  /** Denumirea juridică a operatorului (ex. „Exemplu Software SRL”). */
  legalName: `${PLACEHOLDER_PREFIX} denumirea societății`,
  /** Cod unic de înregistrare (CUI), ex. „RO12345678”. */
  cui: `${PLACEHOLDER_PREFIX} CUI`,
  /** Număr de ordine în Registrul Comerțului, ex. „J40/1234/2026”. */
  regCom: `${PLACEHOLDER_PREFIX} nr. Registrul Comerțului`,
  /** Sediul social, o singură linie. */
  address: `${PLACEHOLDER_PREFIX} adresa sediului social`,
  city: `${PLACEHOLDER_PREFIX} localitatea`,
  country: "România",
  /** Telefon de contact, format internațional. */
  phone: `${PLACEHOLDER_PREFIX} telefon`,

  /** Adrese de email publice. */
  email: "contact@deacord.eu",
  supportEmail: "suport@deacord.eu",
  privacyEmail: "confidentialitate@deacord.eu",
  /** Responsabil cu protecția datelor (DPO), dacă a fost desemnat. */
  dpo: `${PLACEHOLDER_PREFIX} DPO desemnat sau „nu este cazul”`,

  /** Unde sunt găzduite datele (centrul de date / furnizorul și țara din UE). */
  hosting: `${PLACEHOLDER_PREFIX} furnizor de găzduire și țara (UE)`,
  /** Sub-împuterniciții folosiți efectiv (email, SMS/WhatsApp, găzduire). */
  subprocessors: [
    {
      name: `${PLACEHOLDER_PREFIX} furnizor de găzduire`,
      purpose: "Găzduirea aplicației și a bazei de date",
      location: `${PLACEHOLDER_PREFIX} țara (UE)`,
    },
    {
      name: `${PLACEHOLDER_PREFIX} furnizor de email tranzacțional`,
      purpose: "Trimiterea invitațiilor, codurilor OTP și notificărilor pe email",
      location: `${PLACEHOLDER_PREFIX} țara`,
    },
    {
      name: `${PLACEHOLDER_PREFIX} furnizor SMS / WhatsApp`,
      purpose: "Trimiterea invitațiilor și codurilor OTP prin SMS și WhatsApp",
      location: `${PLACEHOLDER_PREFIX} țara`,
    },
  ],

  /** Data ultimei actualizări a documentelor legale (afișată pe pagini). */
  legalUpdated: "12 decembrie 2026",
  /** Instanța competentă / legea aplicabilă pentru Termeni. */
  jurisdiction: `${PLACEHOLDER_PREFIX} instanța competentă (ex. instanțele de la sediul operatorului)`,
} as const;

export function isPlaceholder(value: string) {
  return value.startsWith(PLACEHOLDER_PREFIX);
}
