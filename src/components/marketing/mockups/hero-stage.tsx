import { ContractPage } from "./contract-page";
import { DEMO } from "./data";
import { Phone, PhoneSignScreen } from "./phone";

const SIGNERS = [
  { n: "1", name: DEMO.sender.name, org: DEMO.sender.company, badge: "badge-ok", status: "Semnat", meta: "10:42 · email" },
  { n: "2", name: DEMO.signer.name, org: DEMO.signer.company, badge: "badge-accent", status: "Deschis", meta: "acum · WhatsApp" },
  { n: "cc", name: DEMO.cc.name, org: "primește copia", badge: "", status: "Copie", meta: "la final · email" },
];

const ACTIVITY = [
  { t: "10:46", e: "Ana Ionescu a deschis documentul" },
  { t: "10:45", e: "Trimis pe WhatsApp către Ana Ionescu" },
  { t: "10:42", e: "Mihai Popescu a semnat" },
];

export function SignerList({ compact = false }: { compact?: boolean }) {
  return (
    <ol className="divide-y divide-line">
      {SIGNERS.map((s) => (
        <li key={s.n} className={`flex items-start gap-2.5 ${compact ? "py-2" : "py-2.5"}`}>
          <span className="num mt-[1px] grid h-[18px] min-w-[18px] place-items-center rounded-full border border-line px-1 text-[9px] font-bold text-muted">
            {s.n}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <span className="truncate text-[12px] font-semibold">{s.name}</span>
              <span className={`badge ${s.badge}`}>{s.status}</span>
            </div>
            <div className="num mt-0.5 flex justify-between gap-2 text-[10.5px] text-muted">
              <span className="truncate">{s.org}</span>
              <span className="shrink-0">{s.meta}</span>
            </div>
          </div>
        </li>
      ))}
    </ol>
  );
}

/** Mockup-ul principal din hero: vederea expeditorului + telefonul semnatarului. */
export function HeroStage() {
  return (
    <div
      className="relative grid items-end gap-6 xl:grid-cols-[minmax(0,1fr)_250px]"
      role="img"
      aria-label="Exemplu din aplicație: un contract trimis la semnat. Prestatorul a semnat, beneficiarul semnează acum de pe telefon."
    >
      <div className="mk-frame mk-ui" aria-hidden>
        {/* bara de context */}
        <div className="mk-frame-bar justify-between">
          <span className="flex min-w-0 items-center gap-1.5">
            <span className="text-muted">Documente</span>
            <span className="text-faint">/</span>
            <span className="truncate text-text">{DEMO.doc}</span>
          </span>
          <span className="flex shrink-0 items-center gap-2">
            <span className="num hidden text-muted sm:inline">1 din 2 semnături</span>
            <span className="badge badge-warn">În curs</span>
          </span>
        </div>

        <div className="grid md:grid-cols-[minmax(0,1fr)_260px]">
          {/* documentul */}
          <div className="relative h-[300px] overflow-hidden bg-bg px-[6%] pt-6 sm:h-[400px] md:h-auto md:min-h-[440px] md:border-r md:border-line">
            <div className="mx-auto max-w-[480px] md:absolute md:inset-x-[6%] md:top-7">
              <ContractPage state="signing" />
            </div>
            <div className="absolute bottom-3 left-1/2 hidden -translate-x-1/2 items-center gap-3 rounded-full border border-line bg-elev px-3 py-1 text-[10.5px] text-muted sm:flex">
              <span className="num">2 / 2</span>
              <span className="h-3 w-px bg-line" />
              <span>100%</span>
            </div>
          </div>

          {/* panoul lateral */}
          <div className="hidden flex-col md:flex">
            <section className="border-b border-line px-3.5 py-3">
              <div className="flex items-center justify-between">
                <h3 className="t-xs font-semibold uppercase tracking-[0.04em] text-muted">Semnatari</h3>
                <span className="t-xs text-muted">în ordine</span>
              </div>
              <SignerList />
            </section>
            <section className="border-b border-line px-3.5 py-3">
              <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-[11px]">
                <dt className="text-muted">Nivel</dt>
                <dd className="text-right">Avansată · OTP</dd>
                <dt className="text-muted">Expiră</dt>
                <dd className="num text-right">26.12.2026</dd>
                <dt className="text-muted">Memento</dt>
                <dd className="text-right">automat, la 48 h</dd>
              </dl>
            </section>
            <section className="flex-1 px-3.5 py-3">
              <h3 className="t-xs font-semibold uppercase tracking-[0.04em] text-muted">Activitate</h3>
              <ul className="mt-2 space-y-1.5">
                {ACTIVITY.map((a) => (
                  <li key={a.t} className="flex gap-2.5 text-[11px]">
                    <span className="num shrink-0 text-faint">{a.t}</span>
                    <span className="text-muted">{a.e}</span>
                  </li>
                ))}
              </ul>
            </section>
            <div className="flex gap-2 border-t border-line px-3.5 py-3">
              <span className="btn btn-sm flex-1">Trimite memento</span>
              <span className="btn btn-sm">Editează</span>
            </div>
          </div>
        </div>

        {/* semnatarii, sub document, pe ecrane mici */}
        <div className="border-t border-line px-3.5 py-1 md:hidden">
          <SignerList compact />
        </div>
      </div>

      <div className="hidden justify-center xl:flex xl:pb-0" aria-hidden>
        <Phone className="mk-cutout w-[250px]">
          <PhoneSignScreen draw />
        </Phone>
      </div>
    </div>
  );
}
