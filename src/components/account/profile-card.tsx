"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Badge, Button, Field, Message, useToast } from "@/components/ui";
import { ApiError, api, errorMessage } from "@/lib/client/api";

export type MeUser = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  emailVerified: boolean;
  totpEnabled: boolean;
  createdAt?: string;
};

/** Nume, telefon și adresa de email (cu stare de confirmare). */
export function ProfileCard({ user, onSaved, devInbox }: { user: MeUser; onSaved: (u: MeUser) => void; devInbox: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const [name, setName] = useState(user.name);
  const [phone, setPhone] = useState(user.phone ?? "");
  const [errors, setErrors] = useState<{ name?: string; phone?: string; form?: string }>({});
  const [busy, setBusy] = useState(false);
  const [resending, setResending] = useState(false);
  const [resent, setResent] = useState(false);

  const dirty = name.trim() !== user.name || (phone.trim() || null) !== (user.phone || null);

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!dirty || busy) return;
    const next: typeof errors = {};
    if (!name.trim()) next.name = "Numele este obligatoriu.";
    if (phone.trim() && !/^[+\d][\d\s().-]{5,}$/.test(phone.trim())) next.phone = "Număr invalid. Exemplu: 0722 123 456 sau +40722123456.";
    setErrors(next);
    if (next.name || next.phone) return;
    setBusy(true);
    try {
      const res = await api<{ user: MeUser }>("/api/account/me", {
        method: "PATCH",
        json: { name: name.trim(), phone: phone.trim() || null },
      });
      onSaved({ ...user, ...res.user });
      setName(res.user.name);
      setPhone(res.user.phone ?? "");
      toast.success("Profil actualizat");
      router.refresh();
    } catch (err) {
      const msg = errorMessage(err);
      if (err instanceof ApiError && /telefon/i.test(msg)) setErrors({ phone: msg });
      else if (err instanceof ApiError && /nume/i.test(msg)) setErrors({ name: msg });
      else setErrors({ form: msg });
    } finally {
      setBusy(false);
    }
  }

  async function resend() {
    setResending(true);
    try {
      const res = await api<{ alreadyVerified?: boolean }>("/api/auth/resend-verification", { method: "POST" });
      if (res?.alreadyVerified) {
        toast.info("Adresa este deja confirmată");
        onSaved({ ...user, emailVerified: true });
      } else {
        setResent(true);
        toast.success("Ți-am trimis un email nou de confirmare", `Verifică ${user.email}. Linkul e valabil 48 de ore.`);
      }
    } catch (err) {
      toast.error("Nu am putut retrimite emailul", errorMessage(err));
    } finally {
      setResending(false);
    }
  }

  return (
    <form onSubmit={save} noValidate className="card">
      <div className="flex flex-col gap-4 p-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Nume"
            name="name"
            autoComplete="name"
            maxLength={120}
            value={name}
            error={errors.name}
            onChange={(e) => {
              setName(e.target.value);
              if (errors.name) setErrors((x) => ({ ...x, name: undefined }));
            }}
          />
          <Field
            label="Telefon"
            optional
            name="phone"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            maxLength={30}
            placeholder="0722 123 456"
            value={phone}
            error={errors.phone}
            hint="Apare în datele tale de expeditor. Îl salvăm în format internațional."
            onChange={(e) => {
              setPhone(e.target.value);
              if (errors.phone) setErrors((x) => ({ ...x, phone: undefined }));
            }}
          />
        </div>
        <div>
          <div className="mb-1.5 text-sm font-semibold text-muted">Email</div>
          <div className="flex min-h-9 flex-wrap items-center gap-x-3 gap-y-2 rounded-md border border-line bg-bg px-2.5 py-1.5">
            <span className="min-w-0 flex-1 truncate" data-testid="profile-email">
              {user.email}
            </span>
            {user.emailVerified ? (
              <Badge tone="ok">Confirmat</Badge>
            ) : (
              <Badge tone="warn">Neconfirmat</Badge>
            )}
          </div>
          {user.emailVerified ? (
            <p className="mt-1.5 text-xs text-muted">Adresa cu care te autentifici. Nu se poate schimba din aplicație.</p>
          ) : (
            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-muted">
              <span>
                {resent ? "Email trimis. Deschide linkul din mesaj ca să confirmi adresa." : "Confirmă adresa ca să primești notificările despre documente."}
              </span>
              <Button size="sm" onClick={resend} loading={resending}>
                {resent ? "Trimite din nou" : "Retrimite emailul de confirmare"}
              </Button>
              {devInbox && resent && (
                <Link href="/app/outbox?kind=email_verify" className="link font-semibold">
                  Vezi în Mesaje trimise →
                </Link>
              )}
            </div>
          )}
        </div>
        {errors.form && <Message tone="error">{errors.form}</Message>}
      </div>
      <div className="flex items-center justify-end gap-2 border-t border-line px-4 py-3">
        {dirty && !busy && (
          <Button
            variant="ghost"
            onClick={() => {
              setName(user.name);
              setPhone(user.phone ?? "");
              setErrors({});
            }}
          >
            Renunță
          </Button>
        )}
        <Button type="submit" variant="primary" disabled={!dirty} loading={busy}>
          Salvează profilul
        </Button>
      </div>
    </form>
  );
}
