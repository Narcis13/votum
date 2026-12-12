"use client";

import { useState, type FormEvent } from "react";
import { AuthHeading } from "@/components/shell/auth-frame";
import { Button, Field, Message, PasswordStrength, passwordValid } from "@/components/ui";
import { ApiError, api, errorMessage } from "@/lib/client/api";

export function ResetForm({ token }: { token: string }) {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [errors, setErrors] = useState<{ password?: string; confirm?: string }>({});
  const [error, setError] = useState<{ message: string; expired: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    const errs: typeof errors = {};
    if (!passwordValid(password)) errs.password = "Parola nu îndeplinește cerințele de mai jos.";
    if (confirm !== password) errs.confirm = "Parolele nu coincid.";
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setError(null);
    setBusy(true);
    try {
      await api("/api/auth/reset", { json: { token, password }, redirectOn401: false });
      setDone(true);
    } catch (err) {
      const expired = err instanceof ApiError && (err.status === 400 || err.status === 404 || err.status === 410);
      setError({ message: errorMessage(err), expired });
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <div>
        <AuthHeading title="Parola a fost schimbată">
          Intră în cont cu parola nouă. Linkul folosit nu mai funcționează.
        </AuthHeading>
        <Button href="/login" variant="primary" size="lg" block>
          Intră în cont
        </Button>
      </div>
    );
  }

  return (
    <div>
      <AuthHeading title="Alege o parolă nouă">Linkul funcționează o singură dată.</AuthHeading>
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <div>
          <Field
            label="Parolă nouă"
            name="password"
            type="password"
            revealable
            autoFocus
            autoComplete="new-password"
            value={password}
            error={errors.password}
            aria-describedby="reset-strength"
            onChange={(e) => {
              setPassword(e.target.value);
              if (errors.password) setErrors((x) => ({ ...x, password: undefined }));
            }}
          />
          <PasswordStrength id="reset-strength" password={password} className="mt-2.5" />
        </div>
        <Field
          label="Confirmă parola"
          name="confirm"
          type="password"
          autoComplete="new-password"
          value={confirm}
          error={errors.confirm}
          onChange={(e) => {
            setConfirm(e.target.value);
            if (errors.confirm) setErrors((x) => ({ ...x, confirm: undefined }));
          }}
        />
        {error && (
          <Message
            tone="error"
            title={error.expired ? "Linkul nu mai e valabil" : undefined}
            action={
              error.expired ? (
                <Button size="sm" href="/forgot-password">
                  Cere alt link
                </Button>
              ) : undefined
            }
          >
            {error.message}
          </Message>
        )}
        <Button type="submit" variant="primary" size="lg" block loading={busy} className="mt-1">
          Salvează parola
        </Button>
      </form>
    </div>
  );
}
