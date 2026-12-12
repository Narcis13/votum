const ROWS = [
  { title: "Contract prestări servicii 128", who: "Ana Ionescu", extra: "+1", tag: "Vânzări", status: "În curs", badge: "badge-warn", progress: "1/2", when: "azi, 10:45" },
  { title: "Acord GDPR — angajați 2027", who: "Trimitere în masă", extra: "42", tag: "HR", status: "În curs", badge: "badge-warn", progress: "37/42", when: "azi, 09:12" },
  { title: "Ofertă comercială Q1", who: "Livada Verde SRL", extra: "", tag: "Vânzări", status: "Finalizat", badge: "badge-ok", progress: "3/3", when: "ieri" },
  { title: "Act adițional nr. 4", who: "Dan Stoica", extra: "", tag: "", status: "Trimis", badge: "badge-accent", progress: "0/1", when: "ieri" },
  { title: "Proces-verbal predare-primire", who: "Elena Vasile", extra: "", tag: "Logistică", status: "Refuzat", badge: "badge-danger", progress: "0/1", when: "10 dec." },
  { title: "NDA furnizor nou", who: "—", extra: "", tag: "", status: "Ciornă", badge: "", progress: "—", when: "9 dec." },
];

const FILTERS = [
  ["Toate", "128"],
  ["De semnat de mine", "2"],
  ["În curs", "9"],
  ["Finalizate", "114"],
  ["Expirate", "3"],
];

export function DashboardMock() {
  return (
    <div
      className="mk-frame mk-ui"
      role="img"
      aria-label="Exemplu din aplicație: lista de documente, cu filtre după status, etichete și progresul semnăturilor."
    >
      <div aria-hidden>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3">
          <div className="flex items-center gap-3">
            <span className="text-[14px] font-bold">Documente</span>
            <span className="hidden h-7 w-[260px] items-center truncate whitespace-nowrap rounded-md border border-line bg-bg px-2.5 text-faint sm:flex">
              Caută după titlu, semnatar, etichetă
            </span>
          </div>
          <span className="btn btn-primary btn-sm">Trimite la semnat</span>
        </div>
        <div className="flex gap-1.5 overflow-hidden border-b border-line px-4 py-2.5">
          {FILTERS.map(([f, n], i) => (
            <span key={f} className={`chip ${i === 0 ? "chip-active" : ""}`}>
              {f} <span className="num opacity-70">{n}</span>
            </span>
          ))}
        </div>
        <table className="table">
          <thead>
            <tr>
              <th>Document</th>
              <th className="hidden md:table-cell">Destinatari</th>
              <th>Status</th>
              <th className="hidden !text-right sm:table-cell">Semnat</th>
              <th className="hidden !text-right lg:table-cell">Actualizat</th>
            </tr>
          </thead>
          <tbody>
            {ROWS.map((r) => (
              <tr key={r.title}>
                <td className="max-w-0 w-full md:w-auto md:max-w-none">
                  <div className="flex items-center gap-2">
                    <span className="truncate font-semibold">{r.title}</span>
                    {r.tag ? (
                      <span className="hidden shrink-0 xl:inline-flex">
                        <span className="chip !cursor-default !py-0 !text-[10px]">{r.tag}</span>
                      </span>
                    ) : null}
                  </div>
                </td>
                <td className="hidden whitespace-nowrap text-muted md:table-cell">
                  {r.who}
                  {r.extra ? <span className="num text-faint"> · {r.extra}</span> : null}
                </td>
                <td>
                  <span className={`badge ${r.badge}`}>{r.status}</span>
                </td>
                <td className="num hidden text-right text-muted sm:table-cell">{r.progress}</td>
                <td className="num hidden whitespace-nowrap text-right text-muted lg:table-cell">{r.when}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
