import type { ReactNode } from "react";
import { DEMO } from "./data";
import { Signature } from "./signature";

export function Phone({ children, className = "", label }: { children: ReactNode; className?: string; label?: string }) {
  return (
    <div className={`mk-phone ${className}`} role={label ? "img" : undefined} aria-label={label}>
      <div className="mk-phone-screen mk-ui" aria-hidden={label ? true : undefined}>
        <div className="mk-phone-notch" />
        <div className="num flex h-[34px] shrink-0 items-end justify-between px-6 pb-1 text-[10px] font-semibold">
          <span>10:46</span>
          <span className="text-muted">5G</span>
        </div>
        {children}
      </div>
    </div>
  );
}

function SignerTopBar({ step }: { step: string }) {
  return (
    <div className="flex items-center justify-between border-b border-line px-3.5 py-2">
      <span className="text-[13px] font-extrabold tracking-[-0.02em]">deacord</span>
      <span className="text-[10px] text-muted">{step}</span>
    </div>
  );
}

/** Ecranul semnatarului: alege metoda și semnează. */
export function PhoneSignScreen({ draw = false }: { draw?: boolean }) {
  return (
    <>
      <SignerTopBar step="Pas 2 din 2" />
      <div className="flex flex-1 flex-col gap-2.5 px-3.5 pt-3">
        <div>
          <p className="t-2xs font-semibold uppercase tracking-[0.04em] text-muted">De la {DEMO.sender.company}</p>
          <p className="mt-0.5 text-[12px] font-semibold leading-snug">{DEMO.doc}</p>
        </div>

        <div className="flex items-center gap-2.5 rounded-md border border-line bg-bg p-2">
          <div className="h-[38px] w-[29px] shrink-0 rounded-[2px] bg-paper px-[4px] pt-[5px]">
            {[100, 80, 92, 70, 86].map((w, i) => (
              <div key={i} className="mb-[3px] h-[2px] rounded-full bg-[#d5dae2]" style={{ width: `${w}%` }} />
            ))}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-semibold">2 pagini · citit</p>
            <p className="t-2xs text-muted">Câmpurile tale: semnătură, dată</p>
          </div>
          <span className="text-[10px] font-semibold text-accent">Vezi</span>
        </div>

        <div>
          <p className="t-2xs mb-1 text-muted">Semnezi ca</p>
          <div className="rounded-md border border-line bg-bg px-2.5 py-1.5 text-[11.5px]">{DEMO.signer.name}</div>
        </div>

        <div className="flex gap-1">
          {["Desenează", "Scrie", "Încarcă"].map((t, i) => (
            <span
              key={t}
              className={`flex-1 rounded-full border py-1 text-center text-[10px] font-semibold ${
                i === 0 ? "border-accent bg-accent-fill text-accent" : "border-line text-muted"
              }`}
            >
              {t}
            </span>
          ))}
        </div>

        <div className="relative h-[92px] rounded-md bg-paper">
          <Signature who="ana" draw={draw} strokeWidth={2.2} className="absolute inset-x-2 top-2 h-[64px] w-[calc(100%-16px)] text-paper-ink" />
          <div className="absolute inset-x-3 bottom-4 border-b border-dashed border-[#c9ced8]" />
          <span className="absolute bottom-1 left-3 text-[8px] text-[#8a93a3]">Semnează cu degetul</span>
          <span className="absolute bottom-1 right-3 text-[8px] text-[#8a93a3]">Șterge</span>
        </div>

        <label className="flex items-start gap-2 text-[10px] leading-snug text-muted">
          <span className="mt-[1px] grid h-3 w-3 shrink-0 place-content-center rounded-[3px] bg-accent text-[8px] font-extrabold text-on-accent">
            ✓
          </span>
          Sunt de acord să semnez electronic acest document și am citit conținutul lui.
        </label>

        <div className="mt-auto pb-3.5">
          <div className="rounded-md bg-accent py-2 text-center text-[12px] font-bold text-on-accent">Semnează</div>
          <p className="mt-2 text-center text-[9px] text-faint">Fără cont · fără aplicație</p>
        </div>
      </div>
    </>
  );
}

/** Ecranul de confirmare OTP (semnătură avansată). */
export function PhoneOtpScreen() {
  return (
    <>
      <SignerTopBar step="Confirmare" />
      <div className="flex flex-1 flex-col px-3.5 pt-4">
        <p className="t-2xs font-semibold uppercase tracking-[0.04em] text-muted">Semnătură avansată</p>
        <p className="mt-1 text-[14px] font-bold leading-snug tracking-[-0.01em]">Introdu codul primit</p>
        <p className="mt-1.5 text-[10.5px] leading-snug text-muted">
          L-am trimis prin SMS la <span className="num text-text">{DEMO.signer.phone}</span>. Expiră în 10 minute.
        </p>
        <OtpBoxes className="mt-4" size="sm" />
        <p className="num mt-3 text-[10px] text-muted">
          Retrimite în <span className="text-text">0:42</span> · <span className="text-accent">alt canal</span>
        </p>
        <div className="mt-auto pb-3.5">
          <div className="rounded-md bg-accent py-2 text-center text-[12px] font-bold text-on-accent">
            Confirmă și semnează
          </div>
        </div>
      </div>
    </>
  );
}

/** Ecranul de revizuire: documentul cu câmpul de semnat evidențiat. */
export function PhoneReviewScreen() {
  return (
    <>
      <SignerTopBar step="Pas 1 din 2" />
      <div className="flex flex-1 flex-col gap-2 overflow-hidden px-3 pt-3">
        <p className="text-[11px] leading-snug text-muted">
          <span className="font-semibold text-text">{DEMO.sender.name}</span> îți cere semnătura pe 1 document.
        </p>
        <div className="mk-paper relative flex-1 overflow-hidden px-3 pt-3">
          <p className="text-[7px] font-extrabold uppercase tracking-[0.08em]">Contract de prestări servicii</p>
          <div className="mt-2 space-y-[5px]">
            {[100, 94, 97, 88, 96, 72, 100, 91, 84, 60].map((w, i) => (
              <div key={i} className="h-[3px] rounded-full bg-[#e3e7ee]" style={{ width: `${w}%` }} />
            ))}
          </div>
          <div className="mk-field mt-6 h-[30px] w-[58%]">
            <span className="mk-field-tag">Semnează aici</span>
          </div>
          <div className="mt-3 space-y-[5px]">
            {[100, 86, 93, 97, 64, 100, 90, 95, 78, 100, 88, 70, 96, 84].map((w, i) => (
              <div key={i} className="h-[3px] rounded-full bg-[#e3e7ee]" style={{ width: `${w}%` }} />
            ))}
          </div>
        </div>
        <div className="pb-3">
          <div className="rounded-md bg-accent py-2 text-center text-[12px] font-bold text-on-accent">Continuă</div>
        </div>
      </div>
    </>
  );
}

export function OtpBoxes({ className = "", size = "md" }: { className?: string; size?: "sm" | "md" }) {
  const digits = ["4", "8", "2", "1", "9", ""];
  const box = size === "sm" ? "h-9 text-[16px]" : "h-12 text-[22px] md:h-14 md:text-[26px]";
  return (
    <div className={`grid grid-cols-6 gap-1.5 ${className}`}>
      {digits.map((d, i) => (
        <span
          key={i}
          className={`num grid place-items-center rounded-md border bg-bg font-bold ${box} ${
            i === 5 ? "border-accent" : "border-line-strong"
          }`}
        >
          {d || <span className="h-[45%] w-px bg-accent" />}
        </span>
      ))}
    </div>
  );
}
