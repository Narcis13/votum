import type { ReactNode } from "react";
import Link from "next/link";
import { minPlanName } from "@/components/marketing/features";
import { DashboardMock } from "@/components/marketing/mockups/dashboard";
import { BulkMock, EditorMock, OrderMock, TeamMock } from "@/components/marketing/mockups/features";
import { EmailMessage, SmsMessage, WhatsappMessage } from "@/components/marketing/mockups/messages";
import { Phone, PhoneOtpScreen, PhoneReviewScreen, PhoneSignScreen } from "@/components/marketing/mockups/phone";
import { AuditTrail, SealedFileCard, VerifyReport } from "@/components/marketing/mockups/proof";
import { PLANS, TRIAL_DAYS } from "@/components/marketing/pricing-data";
import { pageMetadata } from "@/components/marketing/seo";
import { ArrowLink, PageHero } from "@/components/marketing/ui";

export const metadata = pageMetadata({
  path: "/functionalitati",
  title: "Funcționalități",
  description:
    "Editor de câmpuri, trimitere pe email, SMS și WhatsApp, semnătură avansată cu OTP, ordine de semnare, șabloane, trimitere în masă, echipe, jurnal de audit, sigiliu PAdES și verificare offline.",
});

const TOC = [
  ["editor", "Editor și câmpuri"],
  ["canale", "Canale"],
  ["semnare", "Semnarea"],
  ["otp", "Semnătură avansată"],
  ["ordine", "Ordine și mementouri"],
  ["sabloane", "Șabloane și masă"],
  ["echipe", "Echipe"],
  ["audit", "Audit și sigiliu"],
  ["verificare", "Verificare"],
] as const;

function Feature({
  id,
  index,
  eyebrow,
  title,
  body,
  points,
  plan,
  mock,
  flip = false,
  extra,
}: {
  id: string;
  index: string;
  eyebrow: string;
  title: string;
  body: ReactNode;
  points: string[];
  plan?: string | null;
  mock: ReactNode;
  flip?: boolean;
  extra?: ReactNode;
}) {
  return (
    <section id={id} className="mk-section mk-anchor" aria-labelledby={`${id}-t`}>
      <div className="mk-container grid items-center gap-12 lg:grid-cols-2 lg:gap-16">
        <div className={flip ? "lg:order-2" : ""}>
          <p className="mk-eyebrow">
            <span className="idx">{index}</span>
            <span aria-hidden className="h-px w-5 bg-line-strong" />
            <span>{eyebrow}</span>
            {plan ? <span className="badge badge-accent">{plan}</span> : null}
          </p>
          <h2 id={`${id}-t`} className="mk-h2 mt-5 !text-[clamp(28px,3.4vw,42px)]">
            {title}
          </h2>
          <div className="mk-lead mt-5 !text-[17px]">{body}</div>
          <ul className="mk-checks mt-7 text-[15px] text-muted">
            {points.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
          {extra ? <div className="mt-7">{extra}</div> : null}
        </div>
        <div className={`min-w-0 ${flip ? "lg:order-1" : ""}`}>{mock}</div>
      </div>
    </section>
  );
}

export default function FeaturesPage() {
  const pro = PLANS.pro;
  return (
    <>
      <PageHero
        eyebrow="Funcționalități"
        title="Tot ce trebuie ca un document să plece azi și să se întoarcă semnat."
        lead="De la plasarea câmpurilor până la PDF-ul sigilat pe care îl poate verifica oricine. Fiecare secțiune de mai jos arată ecranul real."
      >
        <nav aria-label="Pe această pagină" className="mt-10 flex flex-wrap gap-2">
          {TOC.map(([id, label]) => (
            <a key={id} href={`#${id}`} className="chip !min-h-[34px] !px-3 !text-[13px]">
              {label}
            </a>
          ))}
        </nav>
      </PageHero>

      <Feature
        id="editor"
        index="01"
        eyebrow="Editor și câmpuri"
        title="Tragi câmpurile pe document. Fiecare semnatar vede doar ce e al lui."
        body={`Încarci PDF-uri, imagini sau fișiere Word și Excel, pe care le convertim în PDF. Pui până la ${pro.limits.documentsPerEnvelope} documente într-un plic (${pro.name}) și le pregătești pe toate în același editor.`}
        points={[
          "8 tipuri de câmpuri: semnătură, inițiale, dată, nume, text, bifă, ștampilă, atașament",
          "câmpuri obligatorii sau opționale, atribuite unui semnatar",
          "data și numele se completează automat la semnare",
        ]}
        mock={<EditorMock />}
      />

      <Feature
        id="canale"
        index="02"
        eyebrow="Canale"
        plan={`SMS și WhatsApp din ${minPlanName("smsWhatsapp")}`}
        title="Email, SMS sau WhatsApp, ales pentru fiecare semnatar."
        body="Unii oameni nu-și deschid emailul cu zilele, dar răspund pe WhatsApp în cinci minute. Alegi canalul potrivit fiecăruia, iar linkul personal ajunge acolo."
        points={[
          "un link unic pentru fiecare semnatar, care expiră la termen",
          "documentul final ajunge la toți, inclusiv la cei din copie",
          "fiecare mesaj trimis apare în jurnalul de audit",
        ]}
        flip
        mock={
          <div className="grid gap-4">
            <WhatsappMessage />
            <SmsMessage />
            <EmailMessage />
          </div>
        }
      />

      <Feature
        id="semnare"
        index="03"
        eyebrow="Experiența semnatarului"
        title="Semnează de pe telefon, fără cont și fără aplicație."
        body="Semnatarul deschide linkul, citește documentul, completează câmpurile lui și semnează: desenează cu degetul, scrie numele sau încarcă o imagine a semnăturii."
        points={[
          "merge în browserul telefonului, tabletei sau calculatorului",
          "își exprimă explicit acordul de a semna electronic",
          "poate refuza și scrie motivul, iar tu afli imediat",
        ]}
        mock={
          <div className="flex justify-center gap-5" aria-hidden>
            <Phone className="hidden w-[240px] sm:block">
              <PhoneReviewScreen />
            </Phone>
            <Phone className="w-[260px] sm:w-[240px]">
              <PhoneSignScreen />
            </Phone>
          </div>
        }
      />

      <Feature
        id="otp"
        index="04"
        eyebrow="Semnătură avansată"
        plan={minPlanName("advancedSignature")}
        title="Un cod pe telefon, legat de semnătură."
        body="Pentru documentele cu miză mare, ceri confirmarea identității printr-un cod unic (OTP) trimis prin SMS, WhatsApp sau email. Codul verificat intră în dovezi și în certificatul de audit."
        points={[
          "alegi nivelul de semnătură pentru fiecare plic",
          "codul expiră repede și poate fi retrimis pe alt canal",
          "certificatul arată ce canal a primit codul și când a fost confirmat",
        ]}
        flip
        mock={
          <div className="flex justify-center" aria-hidden>
            <Phone className="w-[260px]">
              <PhoneOtpScreen />
            </Phone>
          </div>
        }
      />

      <Feature
        id="ordine"
        index="05"
        eyebrow="Ordine, mementouri, control"
        title="Știi mereu cine urmează și ce mai lipsește."
        body="Semnatarii primesc documentul pe rând, când ordinea contează, sau toți deodată. Mementourile pleacă singure, iar tu poți interveni oricând."
        points={[
          "ordine secvențială sau în paralel",
          "mementouri cu un clic sau automate, termen de expirare",
          "persoane în copie, care primesc doar documentul final",
          `corectezi semnatarii după trimitere (${minPlanName("editAfterSend")}), anulezi oricând`,
        ]}
        mock={<OrderMock />}
      />

      <Feature
        id="sabloane"
        index="06"
        eyebrow="Șabloane și trimitere în masă"
        plan={`trimitere în masă: ${minPlanName("bulkSend")}`}
        title="Contractul pe care îl trimiți des devine un șablon."
        body="Salvezi documentul cu câmpurile puse pe roluri (Client, Angajat, Martor). La următoarea trimitere completezi doar cine are ce rol. Cu o listă CSV, trimiți același șablon la zeci de oameni, fiecare cu plicul lui."
        points={[
          `șabloane nelimitate în ${pro.name}`,
          "un plic separat pentru fiecare rând din CSV",
          "progresul trimiterii în masă, într-un singur loc",
        ]}
        flip
        mock={<BulkMock />}
      />

      <Feature
        id="echipe"
        index="07"
        eyebrow="Echipe"
        plan={minPlanName("teams")}
        title="Documentele firmei nu mai stau în căsuța cuiva."
        body="Colegii văd documentele și șabloanele organizației. Etichetele, căutarea și filtrele fac ca orice contract să fie găsit în câteva secunde."
        points={[
          "roluri de administrator și membru",
          "etichete, căutare după titlu, semnatar și status",
          "autentificare în doi pași și sesiuni pe care le poți închide",
        ]}
        mock={
          <div className="grid gap-4">
            <DashboardMock />
            <div className="max-w-[420px]">
              <TeamMock />
            </div>
          </div>
        }
      />

      <Feature
        id="audit"
        index="08"
        eyebrow="Jurnal de audit și sigiliu"
        title="Fiecare pas, înregistrat. Documentul final, sigilat."
        body="Fiecare acțiune intră într-un jurnal înlănțuit prin hash-uri: cine, când, de unde, de pe ce dispozitiv. La final, documentul e sigilat PAdES și primește certificatul de audit."
        points={[
          "hash SHA-256 al documentului original și al celui final",
          "jurnal în care fiecare eveniment depinde de cel anterior",
          "dovezile complete, atașate în PDF",
        ]}
        flip
        mock={
          <div className="grid gap-4">
            <AuditTrail limit={5} />
            <SealedFileCard />
          </div>
        }
      />

      <Feature
        id="verificare"
        index="09"
        eyebrow="Verificare offline"
        title="Oricine poate verifica documentul. Fără cont, fără internet."
        body={
          <>
            Deschizi PDF-ul în Adobe Acrobat Reader sau îl tragi pe{" "}
            <Link href="/verify" className="mk-link">
              pagina de verificare
            </Link>
            . Verificarea rulează în browser: fișierul nu e încărcat nicăieri.
          </>
        }
        points={[
          "integritatea sigiliului și acoperirea întregului fișier",
          "lanțul de încredere al certificatului de sigiliu",
          "lanțul de audit, recalculat eveniment cu eveniment",
        ]}
        extra={<ArrowLink href="/verify">Verifică un PDF</ArrowLink>}
        mock={<VerifyReport />}
      />

      <section className="mk-section">
        <div className="mk-container flex flex-col items-start justify-between gap-8 lg:flex-row lg:items-end">
          <h2 className="mk-h2 max-w-[720px]">Încearcă tot, {TRIAL_DAYS} zile, fără card.</h2>
          <div className="flex flex-wrap gap-3">
            <Link href="/signup" className="btn btn-primary mk-btn">
              Încearcă gratuit
            </Link>
            <Link href="/preturi" className="btn mk-btn">
              Vezi prețurile
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
