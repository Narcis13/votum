"use client";

import { useRef, useState, type FormEvent } from "react";
import { Button, Field, Message, PasswordStrength, passwordValid, useToast } from "@/components/ui";
import { ApiError, api, errorMessage } from "@/lib/client/api";

type Errors = { current?: string; next?: string; confirm?: string; form?: string };

/** Schimbarea parolei: cerințe live, confirmare, celelalte sesiuni se închid. */
export function PasswordCard({ email, onChanged }: { email: string; onChanged?: () => void }) {
  const toast = useToast();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState(false);
  const currentRef = useRef<HTMLInputElement>(null);

  const filled = current.length > 0 && next.length > 0 && confirm.length > 0;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    const errs: Errors = {};
    if (!current) errs.current = "Introdu parola curentă.";
    if (!passwordValid(next, email)) errs.next = "Parola nouă nu îndeplinește cerințele de mai jos.";
    else if (next === current) errs.next = "Parola nouă trebuie să fie diferită de cea curentă.";
    if (confirm !== next) errs.confirm = "Parolele nu coincid.";
    setErrors(errs);
    if (errs.current || errs.next || errs.confirm) return;
    setBusy(true);
    try {
      await api("/api/account/password", { json: { currentPassword: current, newPassword: next } });
      setCurrent("");
      setNext("");
      setConfirm("");
      toast.success("Parola a fost schimbată", "Celelalte sesiuni au fost închise; aceasta rămâne activă.");
      onChanged?.();
    } catch (err) {
      const msg = errorMessage(err);
      if (err instanceof ApiError && err.status === 403) {
        setErrors({ current: msg });
        requestAnimationFrame(() => currentRef.current?.select());
      } else if (err instanceof ApiError && err.status === 400 && /parol/i.test(msg)) setErrors({ next: msg });
      else setErrors({ form: msg });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="card">
      <div className="flex flex-col gap-4 p-4">
        {/* câmp ascuns pentru managerele de parole */}
        <input type="text" name="username" autoComplete="username" value={email} readOnly hidden />
        <Field
          ref={currentRef}
          label="Parola curentă"
          type="password"
          name="current-password"
          autoComplete="current-password"
          revealable
          value={current}
          error={errors.current}
          onChange={(e) => {
            setCurrent(e.target.value);
            if (errors.current) setErrors((x) => ({ ...x, current: undefined }));
          }}
          className="sm:max-w-[calc(50%-8px)]"
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-2.5">
            <Field
              label="Parola nouă"
              type="password"
              name="new-password"
              autoComplete="new-password"
              revealable
              value={next}
              error={errors.next}
              onChange={(e) => {
                setNext(e.target.value);
                if (errors.next) setErrors((x) => ({ ...x, next: undefined }));
              }}
            />
          </div>
          <Field
            label="Confirmă parola nouă"
            type="password"
            name="confirm-password"
            autoComplete="new-password"
            value={confirm}
            error={errors.confirm}
            onChange={(e) => {
              setConfirm(e.target.value);
              if (errors.confirm) setErrors((x) => ({ ...x, confirm: undefined }));
            }}
          />
        </div>
        <PasswordStrength password={next} email={email} className="sm:max-w-[calc(50%-8px)]" />
        {errors.form && <Message tone="error">{errors.form}</Message>}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3">
        <span className="text-xs text-muted">Te deconectăm de pe celelalte dispozitive.</span>
        <Button type="submit" variant="primary" disabled={!filled} loading={busy}>
          Schimbă parola
        </Button>
      </div>
    </form>
  );
}
