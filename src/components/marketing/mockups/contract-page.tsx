import { DEMO } from "./data";
import { Signature } from "./signature";

/**
 * Pagina de semnături a contractului demo, pe hârtie albă. Folosită în hero și
 * în turul de funcționalități. `state` controlează câmpul beneficiarului.
 */
export function ContractPage({
  state = "signing",
  className = "",
}: {
  state?: "editor" | "signing" | "signed";
  className?: string;
}) {
  return (
    <div className={`mk-paper px-[7%] pb-10 pt-[6%] ${className}`} aria-hidden>
      <div className="flex items-start justify-between gap-4 border-b p-line pb-3">
        <div>
          <p className="text-[10px] font-extrabold uppercase tracking-[0.08em] md:text-[11px]">
            Contract de prestări servicii
          </p>
          <p className="p-muted mt-0.5 text-[8px] md:text-[9px]">Nr. 128 / {DEMO.date} · pagina 2 din 2</p>
        </div>
        <p className="p-muted num shrink-0 text-[8px] md:text-[9px]">ID plic env_7k2m9q</p>
      </div>

      <div className="mk-paper-text mt-3 space-y-2">
        <p className="hidden sm:block">
          <strong className="text-[#10141b]">Art. 6. Durata.</strong> Prezentul contract intră în vigoare la data
          semnării de către ambele părți și este valabil 12 luni, cu prelungire automată dacă niciuna dintre
          părți nu notifică încetarea cu cel puțin 30 de zile înainte.
        </p>
        <p className="hidden sm:block">
          <strong className="text-[#10141b]">Art. 7. Confidențialitate.</strong> Părțile păstrează
          confidențialitatea informațiilor primite în executarea contractului, pe durata acestuia și 2 ani după
          încetare.
        </p>
        <p>
          <strong className="text-[#10141b]">Art. 8. Semnare.</strong> Părțile convin ca prezentul contract să fie
          semnat electronic, iar documentul semnat are aceeași valoare probatorie pentru ambele părți.
        </p>
      </div>

      <div className="mt-6 grid grid-cols-2 gap-[6%]">
        {/* Prestator — deja semnat */}
        <div>
          <p className="text-[8px] font-bold uppercase tracking-[0.06em] md:text-[9px]">Prestator</p>
          <p className="p-muted text-[8px] md:text-[9px]">{DEMO.sender.company}</p>
          <div className="relative mt-2 h-[52px] border-b p-line md:h-[60px]">
            <Signature who="mihai" className="absolute inset-x-0 bottom-1 h-[44px] w-full text-[#10141b] md:h-[52px]" />
          </div>
          <p className="mt-1 text-[8px] font-semibold md:text-[9px]">{DEMO.sender.name}</p>
          <p className="p-muted num text-[7px] md:text-[8px]">Semnat {DEMO.date}, 10:42</p>
        </div>

        {/* Beneficiar — câmpul activ */}
        <div>
          <p className="text-[8px] font-bold uppercase tracking-[0.06em] md:text-[9px]">Beneficiar</p>
          <p className="p-muted text-[8px] md:text-[9px]">{DEMO.signer.company}</p>
          {state === "signed" ? (
            <div className="relative mt-2 h-[52px] border-b p-line md:h-[60px]">
              <Signature who="ana" className="absolute inset-x-0 bottom-1 h-[44px] w-full text-[#10141b] md:h-[52px]" />
            </div>
          ) : (
            <div className="mk-field mt-[18px] h-[48px] md:h-[56px]">
              <span className={`mk-field-tag ${state === "signing" ? "" : ""}`}>
                {state === "editor" ? "Semnătură · Ana I." : "Semnează aici"}
              </span>
              {state === "signing" ? (
                <Signature who="ana" draw className="absolute inset-x-1 bottom-0.5 h-[42px] w-[calc(100%-8px)] text-[#10141b] md:h-[50px]" />
              ) : null}
            </div>
          )}
          <p className="mt-1 text-[8px] font-semibold md:text-[9px]">{DEMO.signer.name}</p>
          <p className="p-muted num text-[7px] md:text-[8px]">
            {state === "signed" ? `Semnat ${DEMO.date}, 10:47` : "Data: se completează automat"}
          </p>
        </div>
      </div>
    </div>
  );
}
