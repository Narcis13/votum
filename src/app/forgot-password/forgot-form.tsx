"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { AuthHeading } from "@/components/shell/auth-frame";
import { Button, Field, Message } from "@/components/ui";
import { api, errorMessage } from "@/lib/client/api";

export function ForgotForm() {
  const [email, setEmail] = useState("");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    const value = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
      setError("Adresa de email nu pare validă.");
      return;
    }
    setError(null);
    setBusy(true);
    try {
      await api("/api/auth/forgot", { json: { email: value }, redirectOn401: false });
      setSentTo(value);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  if (sentTo) {
    return (
      <div>
        <AuthHeading title="Verifică-ți emailul">
          Dacă există un cont DeAcord pentru <span className="font-semibold text-text">{sentTo}</span>, în câteva minute
          primești un link pentru a seta o parolă nouă.
        </AuthHeading>
        <Message tone="info">
          Nu a ajuns? Verifică și dosarul Spam. Linkul funcționează o singură dată și expiră după un timp.
        </Message>
        <div className="mt-6 flex flex-wrap items-center gap-2">
          <Button href="/login" variant="primary" size="lg">
            Înapoi la autentificare
          </Button>
          <Button
            size="lg"
            variant="ghost"
            onClick={() => {
              setSentTo(null);
            }}
          >
            Altă adresă
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div>
      <AuthHeading title="Ai uitat parola?">
        Scrie adresa contului și îți trimitem un link pentru a seta o parolă nouă.
      </AuthHeading>
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <Field
          label="Email"
          name="email"
          type="email"
          autoComplete="email"
          autoFocus
          placeholder="nume@firma.ro"
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            if (error) setError(null);
          }}
        />
        {error && <Message tone="error">{error}</Message>}
        <Button type="submit" variant="primary" size="lg" block loading={busy} className="mt-1">
          Trimite linkul
        </Button>
      </form>
      <p className="mt-6 text-sm text-muted">
        Ți-ai amintit?{" "}
        <Link href="/login" className="link font-semibold">
          Intră în cont
        </Link>
      </p>
    </div>
  );
}
