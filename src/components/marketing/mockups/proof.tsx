import { DEMO, shortHash } from "./data";

/* IP-uri din intervalele rezervate pentru documentație (RFC 5737). */
const EVENTS = [
  { t: "10:31:08", code: "envelope.created", label: "Plic creat", who: "Mihai Popescu", meta: "IP 192.0.2.14", hash: "4e1a07c9d2", tone: "" },
  { t: "10:31:10", code: "envelope.sent", label: "Trimis la semnat", who: "email · WhatsApp", meta: "2 destinatari", hash: "b83f5e2a61", tone: "" },
  { t: "10:42:51", code: "signer.signed", label: "Semnat · simplă", who: "Mihai Popescu", meta: "desen · macOS · Safari", hash: "07dd9c4e35", tone: "ok" },
  { t: "10:46:13", code: "signer.viewed", label: "Document deschis", who: "Ana Ionescu", meta: "IP 198.51.100.7 · iOS", hash: "c2e8a1f094", tone: "" },
  { t: "10:47:20", code: "otp.verified", label: "Cod OTP confirmat", who: "Ana Ionescu", meta: "SMS · +40 7•• ••• 482", hash: "5a9b3d70e8", tone: "accent" },
  { t: "10:47:31", code: "signer.signed", label: "Semnat · avansată", who: "Ana Ionescu", meta: "desen · consimțământ", hash: "e61f02b7c3", tone: "ok" },
  { t: "10:47:33", code: "envelope.completed", label: "Sigilat PAdES", who: "DeAcord", meta: "certificat de audit atașat", hash: "9d40c6a2f1", tone: "ok" },
];

const DOT: Record<string, string> = {
  "": "border-line-strong bg-bg",
  ok: "border-ok bg-ok",
  accent: "border-accent bg-accent",
};

export function AuditTrail({ limit }: { limit?: number }) {
  const offset = limit ? EVENTS.length - limit : 0;
  const rows = EVENTS.slice(offset);
  return (
    <div
      className="mk-frame mk-ui"
      role="img"
      aria-label="Exemplu de jurnal de audit: fiecare eveniment are oră, autor, context și un hash legat de evenimentul anterior."
    >
      <div className="mk-frame-bar justify-between" aria-hidden>
        <span className="truncate">
          Jurnal de audit · <span className="text-text">{DEMO.docShort}</span>
        </span>
        <span className="num shrink-0 text-faint">{DEMO.date}</span>
      </div>
      <ol className="relative px-3.5 py-3 sm:px-4" aria-hidden>
        <span className="absolute bottom-6 left-[21px] top-6 w-px bg-line sm:left-[23px]" />
        {rows.map((e, i) => (
          <li key={i} className="relative grid grid-cols-[16px_minmax(0,1fr)] gap-x-3 py-[7px]">
            <span className={`relative z-[1] mt-[4px] h-[9px] w-[9px] justify-self-center rounded-full border ${DOT[e.tone]}`} />
            <div className="grid min-w-0 gap-x-4 gap-y-0.5 sm:grid-cols-[minmax(0,1fr)_auto]">
              <div className="min-w-0">
                <p className="flex flex-wrap items-baseline gap-x-2">
                  <span className="num text-faint">{e.t}</span>
                  <span className="font-semibold">{e.label}</span>
                  <span className="truncate text-muted">{e.who}</span>
                </p>
                <p className="t-xs mt-0.5 truncate text-faint">
                  <span className="mono text-muted">{e.code}</span> · {e.meta}
                </p>
              </div>
              <p className="mono t-xs self-start text-faint sm:text-right">
                <span className="text-muted">{e.hash}</span>…
                <span className="hidden sm:inline"> ← {i + offset === 0 ? "genesis" : EVENTS[i + offset - 1].hash.slice(0, 4)}</span>
              </p>
            </div>
          </li>
        ))}
      </ol>
      <div className="t-xs flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-2.5 text-muted" aria-hidden>
        <span>
          hash<sub>n</sub> = SHA-256(hash<sub>n-1</sub> | eveniment)
        </span>
        <span className="text-ok">✓ lanț integru · 7 evenimente</span>
      </div>
    </div>
  );
}

const CHECKS = [
  ["Integritate", "Fișierul e identic cu cel sigilat"],
  ["Semnătura sigiliului", "RSA-3072 · SHA-256 · validă"],
  ["Certificatul sigiliului", "Legat de semnătură (ESS v2)"],
  ["Acoperire", "Sigiliul acoperă tot fișierul"],
  ["Lanț de încredere", "Până la ancora DeAcord"],
  ["Jurnal de audit", "7 evenimente, înlănțuite corect"],
];

export function VerifyReport() {
  return (
    <div
      className="mk-frame mk-ui"
      role="img"
      aria-label="Exemplu de raport de verificare offline: verdict valid, șase verificări trecute și lista semnatarilor."
    >
      <div className="mk-frame-bar justify-between" aria-hidden>
        <span className="truncate">
          deacord.eu/verify · <span className="text-text">{DEMO.sealedFile}</span>
        </span>
        <span className="shrink-0 text-faint">offline</span>
      </div>
      <div className="p-3.5 sm:p-4" aria-hidden>
        <div className="rounded-md border border-[color-mix(in_srgb,var(--ok)_35%,transparent)] bg-ok-fill px-3.5 py-3">
          <p className="flex items-center gap-2 text-[15px] font-extrabold tracking-[-0.01em] text-ok">
            <span>✓</span> Valid
          </p>
          <p className="mt-0.5 text-[11.5px] text-text">Documentul nu a fost modificat după sigilare.</p>
          <p className="mono t-2xs mt-1.5 truncate text-muted">SHA-256 {shortHash(DEMO.hashSealed, 16)}</p>
        </div>
        <ul className="mt-2 divide-y divide-line">
          {CHECKS.map(([k, v]) => (
            <li key={k} className="flex items-baseline gap-2.5 py-[7px]">
              <span className="w-3 shrink-0 text-center font-extrabold text-ok">✓</span>
              <span className="w-[42%] shrink-0 font-semibold sm:w-[38%]">{k}</span>
              <span className="min-w-0 truncate text-muted">{v}</span>
            </li>
          ))}
        </ul>
        <div className="mt-2 rounded-md border border-line bg-bg">
          {[
            [DEMO.sender.name, "simplă", "10:42"],
            [DEMO.signer.name, "avansată · OTP SMS", "10:47"],
          ].map(([n, lvl, t]) => (
            <div key={n} className="flex items-center justify-between gap-3 border-b border-line px-3 py-2 last:border-b-0">
              <span className="truncate font-semibold">{n}</span>
              <span className="num t-xs shrink-0 text-muted">
                {lvl} · {t}
              </span>
            </div>
          ))}
        </div>
        <p className="t-xs mt-3 text-faint">Verificarea a rulat în browser. Fișierul nu a fost încărcat nicăieri.</p>
      </div>
    </div>
  );
}

/** Kit de dovezi: ce conține PDF-ul final. */
export function SealedFileCard() {
  return (
    <div className="mk-frame mk-ui" role="img" aria-label="PDF-ul final: document semnat, certificat de audit, dovezi încorporate și sigiliu PAdES.">
      <div className="mk-frame-bar justify-between" aria-hidden>
        <span className="mono truncate text-text">{DEMO.sealedFile}</span>
        <span className="badge badge-ok">Finalizat</span>
      </div>
      <ul className="divide-y divide-line" aria-hidden>
        {[
          ["Document", "3 pagini, cu semnăturile aplicate"],
          ["Certificat de audit", "cine, când, de unde, cum"],
          ["Dovezi încorporate", "deacord-evidence.json"],
          ["Sigiliu PAdES", "acoperă tot fișierul"],
        ].map(([k, v]) => (
          <li key={k} className="flex items-baseline justify-between gap-3 px-3.5 py-2">
            <span className="font-semibold">{k}</span>
            <span className="t-xs truncate text-muted">{v}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
