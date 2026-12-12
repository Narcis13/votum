import { DEMO } from "./data";
import { FIELD_TYPES } from "./steps";

/** Editorul de câmpuri: paleta, pagina cu câmpurile plasate, proprietățile. */
export function EditorMock() {
  return (
    <div className="mk-frame mk-ui" role="img" aria-label="Editorul de câmpuri: tragi câmpuri pe document și alegi pentru fiecare semnatarul.">
      <div className="mk-frame-bar justify-between" aria-hidden>
        <span className="truncate">
          Pregătește · <span className="text-text">{DEMO.docShort}</span>
        </span>
        <span className="flex shrink-0 items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-accent" /> Ana Ionescu
          <span className="ml-2 h-2 w-2 rounded-full bg-pillar" /> Mihai Popescu
        </span>
      </div>
      <div className="grid grid-cols-[88px_minmax(0,1fr)] sm:grid-cols-[104px_minmax(0,1fr)_150px]" aria-hidden>
        <div className="flex flex-col gap-1 border-r border-line p-2">
          <p className="t-2xs mb-1 font-semibold uppercase tracking-[0.04em] text-muted">Câmpuri</p>
          {FIELD_TYPES.map((f, i) => (
            <span
              key={f}
              className={`rounded border px-1.5 py-[3px] text-[10.5px] ${i === 0 ? "border-accent bg-accent-fill text-accent" : "border-line text-muted"}`}
            >
              {f}
            </span>
          ))}
        </div>
        <div className="bg-bg p-3 sm:p-4">
          <div className="mk-paper relative mx-auto h-[290px] max-w-[300px] px-4 pt-4">
            <p className="text-[8px] font-extrabold uppercase tracking-[0.08em]">Contract de prestări servicii</p>
            <div className="mt-2 space-y-[5px]">
              {[100, 94, 97, 88, 96, 72, 100, 91, 84, 60, 98, 90].map((w, i) => (
                <div key={i} className="h-[3px] rounded-full bg-[#e3e7ee]" style={{ width: `${w}%` }} />
              ))}
            </div>
            <div className="absolute bottom-[78px] left-4 flex w-[calc(100%-32px)] gap-3">
              <div className="mk-field h-[28px] flex-1 !border-[#9b86ff] !bg-[rgba(155,134,255,0.08)]">
                <span className="mk-field-tag !bg-[#9b86ff]">Semnătură · Mihai</span>
              </div>
              <div className="mk-field mk-field-solid h-[28px] flex-1">
                <span className="mk-field-tag">Semnătură · Ana</span>
              </div>
            </div>
            <div className="absolute bottom-[30px] left-4 flex w-[calc(100%-32px)] gap-3">
              <div className="mk-field h-[20px] w-[40%] !border-[#9b86ff] !bg-[rgba(155,134,255,0.08)]">
                <span className="mk-field-tag !bg-[#9b86ff]">Dată</span>
              </div>
              <div className="mk-field h-[20px] w-[24%]">
                <span className="mk-field-tag">Bifă</span>
              </div>
              <div className="mk-field h-[20px] flex-1">
                <span className="mk-field-tag">Ștampilă</span>
              </div>
            </div>
          </div>
        </div>
        <div className="hidden flex-col gap-3 border-l border-line p-3 sm:flex">
          <p className="t-2xs font-semibold uppercase tracking-[0.04em] text-muted">Câmp selectat</p>
          {[
            ["Tip", "Semnătură"],
            ["Semnatar", "Ana Ionescu"],
            ["Pagina", "2"],
          ].map(([k, v]) => (
            <div key={k}>
              <p className="t-2xs text-muted">{k}</p>
              <p className="mt-0.5 rounded border border-line bg-bg px-2 py-1">{v}</p>
            </div>
          ))}
          <p className="flex items-center gap-2">
            <span className="grid h-3 w-3 place-content-center rounded-[3px] bg-accent text-[8px] font-extrabold text-on-accent">✓</span>
            Obligatoriu
          </p>
        </div>
      </div>
    </div>
  );
}

/** Ordinea de semnare, mementourile, termenul. */
export function OrderMock() {
  const steps = [
    { n: "1", who: DEMO.sender.name, what: "Semnat · 10:42", badge: "badge-ok", st: "Semnat" },
    { n: "2", who: DEMO.signer.name, what: "Deschis · memento trimis azi, 10:45", badge: "badge-accent", st: "Deschis" },
    { n: "3", who: "Dan Stoica", what: "Primește linkul după Ana", badge: "", st: "În așteptare" },
  ];
  return (
    <div className="mk-frame mk-ui" role="img" aria-label="Ordinea de semnare secvențială, cu mementouri automate și termen de expirare.">
      <div className="mk-frame-bar justify-between" aria-hidden>
        <span className="text-text">Ordine de semnare</span>
        <span className="flex gap-1">
          <span className="chip chip-active !cursor-default">Secvențial</span>
          <span className="chip !cursor-default">Paralel</span>
        </span>
      </div>
      <ol className="relative p-4" aria-hidden>
        <span className="absolute bottom-10 left-[28px] top-10 w-px bg-line" />
        {steps.map((s) => (
          <li key={s.n} className="relative flex items-center gap-3 py-2">
            <span className="num relative z-[1] grid h-6 w-6 shrink-0 place-items-center rounded-full border border-line-strong bg-elev text-[10px] font-bold">
              {s.n}
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-semibold">{s.who}</p>
              <p className="t-xs truncate text-muted">{s.what}</p>
            </div>
            <span className={`badge ${s.badge}`}>{s.st}</span>
          </li>
        ))}
      </ol>
      <div className="grid grid-cols-2 border-t border-line" aria-hidden>
        <div className="border-r border-line px-4 py-3">
          <p className="t-2xs uppercase tracking-[0.04em] text-muted">Mementouri</p>
          <p className="mt-1 font-semibold">Automat, la 48 h</p>
        </div>
        <div className="px-4 py-3">
          <p className="t-2xs uppercase tracking-[0.04em] text-muted">Expiră</p>
          <p className="num mt-1 font-semibold">26.12.2026</p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2 border-t border-line px-4 py-3" aria-hidden>
        <span className="btn btn-sm">Trimite memento</span>
        <span className="btn btn-sm">Editează semnatarii</span>
        <span className="btn btn-sm btn-danger">Anulează</span>
      </div>
    </div>
  );
}

/** Șablon cu roluri + trimitere în masă din CSV. */
export function BulkMock() {
  const rows = [
    ["Ioana Matei", "ioana.matei@exemplu.ro", "Vânzări"],
    ["Andrei Pop", "+40 723 000 115", "Logistică"],
    ["Cristina Dinu", "cristina.dinu@exemplu.ro", "HR"],
    ["Mihnea Toma", "+40 744 000 902", "Vânzări"],
  ];
  return (
    <div className="mk-frame mk-ui" role="img" aria-label="Trimitere în masă: un șablon cu roluri și o listă CSV cu 42 de destinatari.">
      <div className="mk-frame-bar justify-between" aria-hidden>
        <span className="truncate">
          Șablon · <span className="text-text">Acord GDPR — angajați</span>
        </span>
        <span className="shrink-0 text-faint">rol: Angajat</span>
      </div>
      <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-2.5" aria-hidden>
        <span className="mono t-xs truncate text-muted">angajati-2027.csv</span>
        <span className="num t-xs shrink-0 text-ok">✓ 42 rânduri valide</span>
      </div>
      <table className="table !text-[12px]" aria-hidden>
        <thead>
          <tr>
            <th>Nume</th>
            <th>Email sau telefon</th>
            <th className="hidden sm:table-cell">Departament</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r[0]}>
              <td className="!py-2 font-semibold">{r[0]}</td>
              <td className="num max-w-0 truncate !py-2 text-muted">{r[1]}</td>
              <td className="hidden !py-2 text-muted sm:table-cell">{r[2]}</td>
            </tr>
          ))}
          <tr>
            <td colSpan={3} className="num !py-2 text-faint">
              + încă 38
            </td>
          </tr>
        </tbody>
      </table>
      <div className="flex items-center justify-between gap-3 border-t border-line px-4 py-3" aria-hidden>
        <span className="t-xs text-muted">42 de plicuri separate, câte unul de persoană</span>
        <span className="btn btn-primary btn-sm">Trimite</span>
      </div>
    </div>
  );
}

/** Membrii echipei. */
export function TeamMock() {
  const members = [
    ["Mihai Popescu", "Administrator", "MP"],
    ["Elena Vasile", "Membru", "EV"],
    ["Radu Marin", "Membru", "RM"],
  ];
  return (
    <div className="mk-frame mk-ui" role="img" aria-label="Echipa: membrii organizației și rolurile lor.">
      <div className="mk-frame-bar justify-between" aria-hidden>
        <span className="text-text">{DEMO.sender.company} · Echipă</span>
        <span className="text-faint">3 utilizatori</span>
      </div>
      <ul className="divide-y divide-line" aria-hidden>
        {members.map(([n, r, i]) => (
          <li key={n} className="flex items-center gap-3 px-4 py-2.5">
            <span className="grid h-7 w-7 place-items-center rounded-full bg-hover text-[10px] font-bold text-muted">{i}</span>
            <span className="flex-1 font-semibold">{n}</span>
            <span className={`badge ${r === "Administrator" ? "badge-accent" : ""}`}>{r}</span>
          </li>
        ))}
      </ul>
      <div className="flex items-center justify-between border-t border-line px-4 py-3" aria-hidden>
        <span className="t-xs text-muted">Documente și șabloane comune</span>
        <span className="btn btn-sm">Invită coleg</span>
      </div>
    </div>
  );
}
