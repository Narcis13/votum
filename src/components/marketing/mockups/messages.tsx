import { DEMO } from "./data";

const LINK = "deacord.eu/sign/Qm9xT2…";

function Shell({ head, sub, children }: { head: string; sub: string; children: React.ReactNode }) {
  return (
    <div className="mk-frame mk-ui">
      <div className="mk-frame-bar justify-between">
        <span className="text-text">{head}</span>
        <span className="truncate text-faint">{sub}</span>
      </div>
      <div className="p-4">{children}</div>
    </div>
  );
}

export function EmailMessage() {
  return (
    <Shell head="Email" sub={`către ${DEMO.signer.email}`}>
      <p className="t-xs text-muted">De la: DeAcord în numele {DEMO.sender.company}</p>
      <p className="mt-1 text-[13px] font-semibold">{DEMO.sender.name} îți cere semnătura: {DEMO.docShort}</p>
      <div className="mt-3 rounded-md border border-line bg-bg p-3.5">
        <p className="text-[12px] text-muted">
          Bună, Ana. Ai de semnat <span className="text-text">{DEMO.doc}</span>. Durează cam un minut și nu ai nevoie
          de cont.
        </p>
        <span className="btn btn-primary btn-sm mt-3">Deschide documentul</span>
        <p className="t-2xs mt-3 text-faint">Linkul e personal și expiră pe 26.12.2026.</p>
      </div>
    </Shell>
  );
}

export function SmsMessage() {
  return (
    <Shell head="SMS" sub={DEMO.signer.phone}>
      <div className="max-w-[300px] rounded-2xl rounded-bl-sm border border-line bg-bg px-3.5 py-2.5 text-[12px]">
        {DEMO.sender.company} îți cere semnătura pe „{DEMO.docShort}”. Deschide: <span className="text-accent">{LINK}</span>
      </div>
      <p className="num t-2xs mt-2 text-faint">10:45 · livrat</p>
    </Shell>
  );
}

export function WhatsappMessage() {
  return (
    <Shell head="WhatsApp" sub={DEMO.signer.phone}>
      <div className="max-w-[320px] rounded-2xl rounded-bl-sm border border-line bg-bg px-3.5 py-2.5 text-[12px]">
        <p>
          Bună, Ana. <span className="font-semibold">{DEMO.sender.name}</span> ({DEMO.sender.company}) îți trimite la semnat
          „{DEMO.doc}”.
        </p>
        <p className="mt-2 text-accent">{LINK}</p>
      </div>
      <p className="num t-2xs mt-2 text-faint">10:45 · citit</p>
    </Shell>
  );
}
