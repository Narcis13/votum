"use client";

import Link from "next/link";
import { useRef, useState, type FormEvent } from "react";
import { AuthHeading } from "@/components/shell/auth-frame";
import { Button, Field, Message } from "@/components/ui";
import { api, errorMessage } from "@/lib/client/api";

const DEMO = { email: "demo@deacord.eu", password: "demo1234" };

type Step = "credentials" | "2fa";

export function LoginForm({
  next,
  initialStep = "credentials",
  showDemo,
}: {
  next: string;
  initialStep?: Step;
  showDemo?: boolean;
}) {
  const [step, setStep] = useState<Step>(initialStep);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [recovery, setRecovery] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const passwordRef = useRef<HTMLInputElement>(null);
  const codeRef = useRef<HTMLInputElement>(null);

  function done() {
    window.location.assign(next);
  }

  async function submitCredentials(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setError(null);
    setBusy(true);
    try {
      const res = await api<{ ok?: boolean; twoFactorRequired?: boolean }>("/api/auth/login", {
        json: { email: email.trim(), password },
        redirectOn401: false,
      });
      if (res?.twoFactorRequired) {
        setStep("2fa");
        setBusy(false);
        requestAnimationFrame(() => codeRef.current?.focus());
        return;
      }
      done();
    } catch (err) {
      setBusy(false);
      setError(errorMessage(err));
      requestAnimationFrame(() => passwordRef.current?.select());
    }
  }

  async function submitCode(value = code) {
    if (busy) return;
    const clean = recovery ? value.trim() : value.replace(/\D/g, "");
    if (!recovery && clean.length !== 6) {
      setError("Codul are 6 cifre.");
      return;
    }
    if (recovery && clean.length < 6) {
      setError("Introdu codul de recuperare complet.");
      return;
    }
    setError(null);
    setBusy(true);
    try {
      await api("/api/auth/2fa", { json: { code: clean }, redirectOn401: false });
      done();
    } catch (err) {
      setBusy(false);
      setError(errorMessage(err));
      setCode("");
      requestAnimationFrame(() => codeRef.current?.focus());
    }
  }

  async function restart() {
    setBusy(true);
    try {
      await api("/api/auth/logout", { method: "POST", redirectOn401: false });
    } catch {
      /* sesiunea în așteptare expiră oricum */
    }
    setBusy(false);
    setStep("credentials");
    setCode("");
    setRecovery(false);
    setError(null);
  }

  if (step === "2fa") {
    return (
      <div>
        <AuthHeading title="Verificare în doi pași">
          {recovery
            ? "Introdu unul dintre codurile de recuperare salvate la activarea verificării. Fiecare cod merge o singură dată."
            : "Deschide aplicația de autentificare și introdu codul de 6 cifre pentru DeAcord."}
        </AuthHeading>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submitCode();
          }}
          className="flex flex-col gap-4"
          noValidate
        >
          <Field
            key={recovery ? "rec" : "totp"}
            ref={codeRef}
            label={recovery ? "Cod de recuperare" : "Cod de autentificare"}
            name="code"
            size="lg"
            autoFocus
            value={code}
            autoComplete="one-time-code"
            inputMode={recovery ? "text" : "numeric"}
            maxLength={recovery ? 32 : 6}
            spellCheck={false}
            placeholder={recovery ? "xxxxx-xxxxx" : "000000"}
            controlClassName="mono text-center text-[18px] tracking-[0.3em] placeholder:tracking-[0.3em]"
            onChange={(e) => {
              const v = recovery ? e.target.value : e.target.value.replace(/\D/g, "").slice(0, 6);
              setCode(v);
              if (error) setError(null);
              if (!recovery && v.length === 6) submitCode(v);
            }}
          />
          {error && <Message tone="error">{error}</Message>}
          <Button type="submit" variant="primary" size="lg" block loading={busy}>
            Verifică
          </Button>
        </form>
        <div className="mt-5 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-sm">
          <button
            type="button"
            className="link cursor-pointer"
            onClick={() => {
              setRecovery((r) => !r);
              setCode("");
              setError(null);
            }}
          >
            {recovery ? "Folosește codul din aplicație" : "Folosește un cod de recuperare"}
          </button>
          <button type="button" className="cursor-pointer text-muted transition-colors duration-[120ms] hover:text-text" onClick={restart}>
            ← Alt cont
          </button>
        </div>
      </div>
    );
  }

  return (
    <div>
      <AuthHeading title="Intră în cont">Continuă de unde ai rămas.</AuthHeading>
      <form onSubmit={submitCredentials} className="flex flex-col gap-4">
        <Field
          label="Email"
          name="email"
          type="email"
          autoComplete="email"
          autoFocus
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="nume@firma.ro"
        />
        <Field
          ref={passwordRef}
          label="Parolă"
          labelAside={
            <Link href="/forgot-password" className="link">
              Ai uitat parola?
            </Link>
          }
          name="password"
          type="password"
          revealable
          autoComplete="current-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        {error && <Message tone="error">{error}</Message>}
        <Button type="submit" variant="primary" size="lg" block loading={busy} className="mt-1">
          Intră în cont
        </Button>
      </form>

      <p className="mt-6 text-sm text-muted">
        Nu ai cont?{" "}
        <Link href="/signup" className="link font-semibold">
          Creează unul
        </Link>{" "}
        · 14 zile Pro gratuit, fără card.
      </p>

      {showDemo && (
        <div className="mt-8 flex items-center justify-between gap-3 rounded-md border border-dashed border-line-strong px-3 py-2.5">
          <div className="min-w-0 text-xs leading-snug text-muted">
            <span className="font-semibold text-text">Cont demo</span> · doar în dezvoltare
            <span className="mono block truncate text-faint">{DEMO.email}</span>
          </div>
          <Button
            size="sm"
            onClick={() => {
              setEmail(DEMO.email);
              setPassword(DEMO.password);
              setError(null);
            }}
          >
            Completează
          </Button>
        </div>
      )}
    </div>
  );
}
