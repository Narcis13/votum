"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  Badge,
  Button,
  Checkbox,
  CopyButton,
  Field,
  Message,
  Modal,
  QrCode,
  Skeleton,
  useToast,
} from "@/components/ui";
import { api, errorMessage } from "@/lib/client/api";
import { formatDateTime, plural } from "@/lib/client/format";
import { downloadText } from "./shared";

type Setup = { secret: string; otpauthUri: string };

/** Secretul în grupe de câte 4 caractere, ușor de tastat. */
function groupSecret(s: string) {
  return s.replace(/(.{4})/g, "$1 ").trim();
}

/* --------------------------------------------------- coduri de recuperare */

function RecoveryCodesModal({ codes, email, onDone }: { codes: string[] | null; email: string; onDone: () => void }) {
  const [saved, setSaved] = useState(false);
  const [generatedAt] = useState(() => new Date());
  const all = (codes ?? []).join("\n");

  function download() {
    const text = [
      "DeAcord — coduri de recuperare pentru verificarea în doi pași",
      `Cont: ${email}`,
      `Generate: ${formatDateTime(generatedAt)}`,
      "",
      "Fiecare cod funcționează o singură dată. Păstrează-le într-un loc sigur.",
      "",
      ...(codes ?? []),
      "",
    ].join("\n");
    downloadText("deacord-coduri-recuperare.txt", text);
    setSaved(true);
  }

  return (
    <Modal
      open={Boolean(codes)}
      onClose={() => saved && onDone()}
      dismissible={saved}
      hideClose={!saved}
      title="Salvează codurile de recuperare"
      description="Dacă pierzi telefonul, te autentifici cu unul dintre aceste coduri. Le vezi acum o singură dată."
      footer={
        <Button variant="primary" disabled={!saved} onClick={onDone} data-testid="recovery-done">
          Gata
        </Button>
      }
    >
      <div className="flex flex-col gap-4">
        <ol
          className="grid grid-cols-2 gap-x-4 gap-y-1.5 rounded-lg border border-line bg-bg px-4 py-3.5"
          aria-label="Coduri de recuperare"
          data-testid="recovery-codes"
        >
          {codes?.map((c, i) => (
            <li key={c} className="flex items-baseline gap-2.5">
              <span className="num w-4 flex-none text-right text-xs text-faint">{i + 1}</span>
              <span className="mono text-[13px] tracking-[0.04em]">{c}</span>
            </li>
          ))}
        </ol>
        <div className="flex flex-wrap gap-2">
          <CopyButton value={all} label="Copiază toate" size="md" onCopied={() => setSaved(true)} />
          <Button onClick={download}>Descarcă .txt</Button>
        </div>
        <Checkbox
          label="Am salvat codurile într-un loc sigur"
          description="De exemplu în managerul de parole. Fiecare cod merge o singură dată."
          checked={saved}
          onChange={(e) => setSaved(e.target.checked)}
        />
      </div>
    </Modal>
  );
}

/* ------------------------------------------------- dialog parolă + cod */

function PasswordCodeModal({
  open,
  onClose,
  title,
  description,
  confirmLabel,
  tone,
  onSubmit,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description: string;
  confirmLabel: string;
  tone: "danger" | "primary";
  onSubmit: (password: string, code: string) => Promise<void>;
}) {
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState<{ password?: string; code?: string; form?: string }>({});
  const [busy, setBusy] = useState(false);

  function close() {
    if (busy) return;
    setPassword("");
    setCode("");
    setError({});
    onClose();
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    const errs: typeof error = {};
    if (!password) errs.password = "Introdu parola.";
    if (code.trim().length < 6) errs.code = "Introdu codul de 6 cifre sau un cod de recuperare.";
    setError(errs);
    if (errs.password || errs.code) return;
    setBusy(true);
    try {
      await onSubmit(password, code.trim());
      setPassword("");
      setCode("");
      setError({});
    } catch (err) {
      const msg = errorMessage(err);
      if (/parol/i.test(msg)) setError({ password: msg });
      else if (/cod/i.test(msg)) setError({ code: msg });
      else setError({ form: msg });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={close}
      dismissible={!busy}
      size="sm"
      title={title}
      description={description}
      footer={
        <>
          <Button onClick={close} disabled={busy}>
            Anulează
          </Button>
          <Button type="submit" form="pw-code-form" variant={tone === "danger" ? "danger" : "primary"} loading={busy}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <form id="pw-code-form" onSubmit={submit} noValidate className="flex flex-col gap-3.5">
        <Field
          label="Parola"
          type="password"
          autoComplete="current-password"
          revealable
          value={password}
          error={error.password}
          data-autofocus="true"
          onChange={(e) => setPassword(e.target.value)}
        />
        <Field
          label="Cod din aplicație sau cod de recuperare"
          autoComplete="one-time-code"
          spellCheck={false}
          maxLength={40}
          placeholder="000000"
          value={code}
          error={error.code}
          controlClassName="mono tracking-[0.12em]"
          onChange={(e) => setCode(e.target.value)}
        />
        {error.form && <Message tone="error">{error.form}</Message>}
      </form>
    </Modal>
  );
}

/* ------------------------------------------------------------- cardul 2FA */

export function TwoFactorCard({
  email,
  enabled,
  onChange,
}: {
  email: string;
  enabled: boolean;
  onChange: (enabled: boolean) => void;
}) {
  const toast = useToast();
  const [setup, setSetup] = useState<Setup | null>(null);
  const [starting, setStarting] = useState(false);
  const [code, setCode] = useState("");
  const [codeError, setCodeError] = useState<string | null>(null);
  const [enabling, setEnabling] = useState(false);
  const [codes, setCodes] = useState<string[] | null>(null);
  const [remaining, setRemaining] = useState<number | null>(null);
  const [modal, setModal] = useState<"disable" | "regenerate" | null>(null);
  const codeRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    api<{ remaining: number }>("/api/account/2fa/recovery-codes")
      .then((r) => alive && setRemaining(r.remaining))
      .catch(() => alive && setRemaining(null));
    return () => {
      alive = false;
    };
  }, [enabled, codes]);

  async function start() {
    setStarting(true);
    try {
      const res = await api<Setup>("/api/account/2fa/setup", { method: "POST" });
      setSetup(res);
      setCode("");
      setCodeError(null);
      requestAnimationFrame(() => codeRef.current?.focus({ preventScroll: true }));
    } catch (err) {
      toast.error("Nu am putut porni configurarea", errorMessage(err));
    } finally {
      setStarting(false);
    }
  }

  async function enable(value = code) {
    const clean = value.replace(/\D/g, "");
    if (clean.length !== 6) {
      setCodeError("Codul are 6 cifre.");
      return;
    }
    if (enabling) return;
    setEnabling(true);
    setCodeError(null);
    try {
      const res = await api<{ recoveryCodes: string[] }>("/api/account/2fa/enable", { json: { code: clean } });
      setSetup(null);
      setCode("");
      setCodes(res.recoveryCodes);
      onChange(true);
    } catch (err) {
      setCodeError(errorMessage(err));
      setCode("");
      requestAnimationFrame(() => codeRef.current?.focus());
    } finally {
      setEnabling(false);
    }
  }

  if (codes) {
    return (
      <>
        <EnabledPanel remaining={null} onRegenerate={() => {}} onDisable={() => {}} busy />
        <RecoveryCodesModal
          codes={codes}
          email={email}
          onDone={() => {
            setCodes(null);
            toast.success("Verificarea în doi pași este activă");
          }}
        />
      </>
    );
  }

  if (enabled) {
    return (
      <>
        <EnabledPanel
          remaining={remaining}
          onRegenerate={() => setModal("regenerate")}
          onDisable={() => setModal("disable")}
        />
        <PasswordCodeModal
          open={modal === "regenerate"}
          onClose={() => setModal(null)}
          title="Generează coduri noi"
          description="Codurile vechi nu vor mai funcționa. Confirmă cu parola și un cod din aplicație."
          confirmLabel="Generează"
          tone="primary"
          onSubmit={async (password, c) => {
            const res = await api<{ recoveryCodes: string[] }>("/api/account/2fa/recovery-codes", {
              json: { password, code: c },
            });
            setModal(null);
            setCodes(res.recoveryCodes);
          }}
        />
        <PasswordCodeModal
          open={modal === "disable"}
          onClose={() => setModal(null)}
          title="Dezactivezi verificarea în doi pași?"
          description="Contul va fi protejat doar de parolă. Confirmă cu parola și un cod din aplicație (sau un cod de recuperare)."
          confirmLabel="Dezactivează"
          tone="danger"
          onSubmit={async (password, c) => {
            await api("/api/account/2fa/disable", { json: { password, code: c } });
            setModal(null);
            onChange(false);
            setRemaining(null);
            toast.success("Verificarea în doi pași a fost dezactivată");
          }}
        />
      </>
    );
  }

  if (setup) {
    return (
      <div className="card" data-testid="totp-setup">
        <div className="grid gap-5 p-4 sm:grid-cols-[auto_minmax(0,1fr)] sm:gap-6">
          <div className="flex flex-col items-center gap-2 sm:items-start">
            <QrCode value={setup.otpauthUri} size={168} label="Cod QR pentru aplicația de autentificare" />
            <span className="text-xs text-muted">Scanează cu aplicația</span>
          </div>
          <div className="flex min-w-0 flex-col gap-4">
            <ol className="flex flex-col gap-1.5 text-base">
              <li className="flex gap-2.5">
                <span className="num w-4 flex-none text-muted">1.</span>
                <span className="text-pretty">
                  Deschide o aplicație de autentificare (Google Authenticator, Microsoft Authenticator, 1Password, Bitwarden).
                </span>
              </li>
              <li className="flex gap-2.5">
                <span className="num w-4 flex-none text-muted">2.</span>
                <span>Scanează codul QR sau introdu manual cheia de mai jos.</span>
              </li>
              <li className="flex gap-2.5">
                <span className="num w-4 flex-none text-muted">3.</span>
                <span>Scrie codul de 6 cifre afișat de aplicație.</span>
              </li>
            </ol>
            <div>
              <div className="mb-1.5 text-sm font-semibold text-muted">Cheie pentru introducere manuală</div>
              <div className="flex items-center gap-2 rounded-md border border-line bg-bg py-1 pl-2.5 pr-1">
                <code className="mono min-w-0 flex-1 bg-transparent p-0 text-[13px] tracking-[0.06em] [overflow-wrap:anywhere]" data-testid="totp-secret">
                  {groupSecret(setup.secret)}
                </code>
                <CopyButton value={setup.secret} variant="ghost" />
              </div>
              <p className="mt-1.5 text-xs text-muted">Tip: bazat pe timp (TOTP) · 6 cifre · 30 de secunde.</p>
            </div>
            <form
              noValidate
              onSubmit={(e) => {
                e.preventDefault();
                void enable();
              }}
              className="flex flex-col gap-2"
            >
              <div className="flex flex-wrap items-start gap-2">
                <Field
                  ref={codeRef}
                  label="Cod de verificare"
                  name="totp-code"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  placeholder="000000"
                  value={code}
                  error={codeError}
                  className="w-40"
                  controlClassName="mono text-center text-[15px] tracking-[0.3em]"
                  onChange={(e) => {
                    const v = e.target.value.replace(/\D/g, "").slice(0, 6);
                    setCode(v);
                    if (codeError) setCodeError(null);
                    if (v.length === 6) void enable(v);
                  }}
                />
                <Button type="submit" variant="primary" loading={enabling} className="mt-[23px]">
                  Activează
                </Button>
                <Button variant="ghost" className="mt-[23px]" onClick={() => setSetup(null)} disabled={enabling}>
                  Renunță
                </Button>
              </div>
            </form>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <Badge>Inactivă</Badge>
          <span className="font-semibold">Contul e protejat doar de parolă</span>
        </div>
        <p className="mt-1 text-sm text-muted text-pretty">
          La autentificare îți cerem și un cod din aplicația de pe telefon. Cine îți află parola nu poate intra fără el.
        </p>
      </div>
      <Button variant="primary" onClick={start} loading={starting} className="flex-none">
        Activează
      </Button>
    </div>
  );
}

function EnabledPanel({
  remaining,
  onRegenerate,
  onDisable,
  busy,
}: {
  remaining: number | null;
  onRegenerate: () => void;
  onDisable: () => void;
  busy?: boolean;
}) {
  const low = remaining != null && remaining <= 3;
  return (
    <div className="card" data-testid="totp-enabled">
      <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Badge tone="ok">Activă</Badge>
            <span className="font-semibold">Ceri un cod la fiecare autentificare</span>
          </div>
          <p className="mt-1 text-sm text-muted text-pretty">
            La fiecare autentificare îți cerem codul din aplicația de autentificare.
          </p>
        </div>
      </div>
      <div className="flex flex-col gap-3 border-t border-line px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-h-[19px] text-sm">
          {remaining == null ? (
            busy ? <span className="text-muted">Coduri de recuperare generate</span> : <Skeleton width={180} height={12} />
          ) : (
            <span className={low ? "text-warn" : "text-muted"}>
              <span className="num font-semibold">{plural(remaining, "cod de recuperare rămas", "coduri de recuperare rămase")}</span>
              {low && " — generează altele noi"}
            </span>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={onRegenerate} disabled={busy}>
            Generează coduri noi
          </Button>
          <Button size="sm" variant="danger" onClick={onDisable} disabled={busy}>
            Dezactivează
          </Button>
        </div>
      </div>
    </div>
  );
}

