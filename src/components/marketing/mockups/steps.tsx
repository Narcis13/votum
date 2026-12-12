import { DEMO } from "./data";

export const FIELD_TYPES = ["Semnătură", "Inițiale", "Dată", "Nume", "Text", "Bifă", "Ștampilă", "Atașament"];

/** Pasul 1: documentul încărcat, câmpurile plasate prin drag-and-drop. */
export function UploadMock() {
  return (
    <div className="mk-frame mk-ui h-full" aria-hidden>
      <div className="mk-frame-bar justify-between">
        <span className="mono truncate text-text">{DEMO.file}</span>
        <span className="shrink-0 text-faint">3 pagini</span>
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)_92px]">
        <div className="bg-bg p-3">
          <div className="mk-paper relative h-[150px] px-3 pt-3">
            <div className="space-y-[5px]">
              {[64, 100, 92, 97, 84, 100, 70].map((w, i) => (
                <div key={i} className="h-[3px] rounded-full bg-[#e3e7ee]" style={{ width: `${w}%` }} />
              ))}
            </div>
            <div className="absolute bottom-4 left-3 flex w-[calc(100%-24px)] gap-2">
              <div className="mk-field mk-field-solid h-[26px] flex-1">
                <span className="mk-field-tag">Semnătură</span>
              </div>
              <div className="mk-field h-[26px] w-[34%]">
                <span className="mk-field-tag">Dată</span>
              </div>
            </div>
          </div>
        </div>
        <div className="flex flex-col gap-1 border-l border-line p-2">
          {FIELD_TYPES.slice(0, 6).map((f, i) => (
            <span
              key={f}
              className={`rounded border px-1.5 py-[3px] text-[10px] ${
                i === 0 ? "border-accent bg-accent-fill text-accent" : "border-line text-muted"
              }`}
            >
              {f}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Pasul 2: destinatarii, canalul și ordinea. */
export function SendMock() {
  const rows = [
    { n: "1", name: DEMO.sender.name, to: DEMO.sender.email, ch: "Email" },
    { n: "2", name: DEMO.signer.name, to: "+40 722 000 482", ch: "WhatsApp" },
    { n: "cc", name: DEMO.cc.name, to: "radu@ateliernord.ro", ch: "Email" },
  ];
  return (
    <div className="mk-frame mk-ui h-full" aria-hidden>
      <div className="mk-frame-bar justify-between">
        <span className="text-text">Destinatari</span>
        <span className="shrink-0 text-faint">ordine: secvențială</span>
      </div>
      <ul className="divide-y divide-line">
        {rows.map((r) => (
          <li key={r.n} className="flex items-center gap-2.5 px-3 py-2.5">
            <span className="num grid h-[18px] min-w-[18px] place-items-center rounded-full border border-line px-1 text-[9px] font-bold text-muted">
              {r.n}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold">{r.name}</p>
              <p className="num t-xs truncate text-muted">{r.to}</p>
            </div>
            <span className="chip !cursor-default">{r.ch} ▾</span>
          </li>
        ))}
      </ul>
      <div className="flex items-center justify-between gap-2 border-t border-line px-3 py-2.5">
        <span className="t-xs text-muted">Memento automat la 48 h</span>
        <span className="btn btn-primary btn-sm">Trimite</span>
      </div>
    </div>
  );
}

/** Pasul 3: PDF-ul final. */
export function DoneMock() {
  return (
    <div className="mk-frame mk-ui h-full" aria-hidden>
      <div className="mk-frame-bar justify-between">
        <span className="mono truncate text-text">{DEMO.sealedFile}</span>
        <span className="badge badge-ok">Finalizat</span>
      </div>
      <ul className="divide-y divide-line">
        {[
          ["Semnături", "2 din 2", "text-ok"],
          ["Sigiliu PAdES", "✓ valid", "text-ok"],
          ["Certificat de audit", "ultima pagină", ""],
          ["SHA-256", "3b7e19…a9f8", "mono"],
        ].map(([k, v, c]) => (
          <li key={k} className="flex items-baseline justify-between gap-3 px-3 py-2.5">
            <span className="text-muted">{k}</span>
            <span className={`num font-semibold ${c}`}>{v}</span>
          </li>
        ))}
      </ul>
      <div className="flex gap-2 border-t border-line px-3 py-2.5">
        <span className="btn btn-sm flex-1">Descarcă PDF</span>
        <span className="btn btn-sm">Jurnal</span>
      </div>
    </div>
  );
}
