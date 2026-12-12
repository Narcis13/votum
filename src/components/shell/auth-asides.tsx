import { TRIAL_DAYS, PLANS } from "@/lib/plans";
import { AuthAside } from "./auth-frame";

/** Panoul de la autentificare: ce găsești în cont. */
export function LoginAside() {
  return (
    <AuthAside
      eyebrow="În contul tău"
      title={
        <>
          Trimiți documentul.
          <br />
          Ei semnează.
          <br />
          Tu păstrezi dovada.
        </>
      }
      numbered={false}
      steps={[
        { title: "Statusul fiecărui semnatar", body: "Cine a primit, cine a deschis, cine a semnat — pe fiecare document." },
        { title: "Remindere automate", body: "Semnatarii care întârzie primesc o reamintire la intervalul ales de tine." },
        { title: "Jurnal de audit", body: "Fiecare pas e înregistrat: oră, adresă IP, canal și metoda de verificare." },
        { title: "Sigiliu PAdES", body: "Orice modificare ulterioară a PDF-ului semnat devine vizibilă la verificare." },
      ]}
    />
  );
}

/** Panoul de la înregistrare: ce urmează după creare. */
export function SignupAside() {
  return (
    <AuthAside
      eyebrow="Ce urmează"
      title="Primul document trimis la semnat în câteva minute."
      steps={[
        { title: "Încarci PDF-ul", body: `Contract, ofertă, proces-verbal — până la ${PLANS.pro.limits.maxFileMb} MB pe fișier.` },
        { title: "Așezi câmpurile", body: "Semnătură, dată, inițiale sau text, pentru fiecare semnatar." },
        { title: "Trimiți linkul", body: "Pe email, SMS sau WhatsApp. Semnatarii nu au nevoie de cont." },
        { title: "Primești documentul sigilat", body: "PDF cu sigiliu PAdES și jurnal de audit, verificabil oricând." },
      ]}
      note={`După cele ${TRIAL_DAYS} zile de Pro, contul trece pe planul Personal, gratuit, dacă nu alegi altul. Nu ți se cere card.`}
    />
  );
}

/** Panou pentru recuperarea parolei / verificarea emailului. */
export function SecurityAside() {
  return (
    <AuthAside
      eyebrow="Securitatea contului"
      title="Contul tău, sub controlul tău."
      numbered={false}
      steps={[
        { title: "Linkuri de unică folosință", body: "Linkurile de resetare și confirmare funcționează o singură dată și expiră." },
        { title: "Verificare în doi pași", body: "Activează codurile TOTP din Profil și securitate pentru un strat în plus." },
        { title: "Parola nu e stocată în clar", body: "Păstrăm doar un hash al parolei; nimeni din DeAcord nu o poate citi." },
      ]}
    />
  );
}

/** Panou pentru invitații în echipă. */
export function InviteAside() {
  return (
    <AuthAside
      eyebrow="Lucru în echipă"
      title="Un singur loc pentru documentele firmei."
      numbered={false}
      steps={[
        { title: "Documente comune", body: "Membrii organizației văd plicurile și șabloanele echipei." },
        { title: "Roluri clare", body: "Proprietarul și administratorii gestionează echipa, abonamentul și integrările." },
        { title: "Mai multe organizații", body: "Treci dintr-o organizație în alta din bara laterală, fără alt cont." },
      ]}
    />
  );
}
