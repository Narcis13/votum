"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { roleLabel } from "@/components/shell/roles";
import { AuthHeading } from "@/components/shell/auth-frame";
import { Button, Field, Message, PasswordStrength, Skeleton, passwordValid } from "@/components/ui";
import { api, errorMessage } from "@/lib/client/api";

type Invitation = { orgName: string; email: string; role: string; inviterName: string; hasAccount: boolean };

type Errors = Partial<Record<"name" | "email" | "password", string>>;

export function SignupForm({
  invite,
  plan,
  loginHref,
}: {
  invite: string | null;
  plan: { id: string; name: string } | null;
  loginHref: string;
}) {
  const [name, setName] = useState("");
  const [orgName, setOrgName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [invitation, setInvitation] = useState<Invitation | null>(null);
  const [inviteState, setInviteState] = useState<"none" | "loading" | "ok" | "invalid">(invite ? "loading" : "none");

  useEffect(() => {
    if (!invite) return;
    const ctrl = new AbortController();
    api<Invitation>(`/api/invitations/${encodeURIComponent(invite)}`, { signal: ctrl.signal, redirectOn401: false })
      .then((inv) => {
        setInvitation(inv);
        setEmail((e) => e || inv.email || "");
        setInviteState("ok");
      })
      .catch((e) => {
        if (e instanceof DOMException && e.name === "AbortError") return;
        setInviteState("invalid");
      });
    return () => ctrl.abort();
  }, [invite]);

  function validate(): Errors {
    const errs: Errors = {};
    if (name.trim().length < 2) errs.name = "Scrie numele și prenumele.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) errs.email = "Adresa de email nu pare validă.";
    if (!passwordValid(password, email)) errs.password = "Parola nu îndeplinește cerințele de mai jos.";
    return errs;
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    const errs = validate();
    setErrors(errs);
    if (Object.keys(errs).length) {
      const first = Object.keys(errs)[0];
      document.getElementById(`signup-${first}`)?.focus();
      return;
    }
    setError(null);
    setBusy(true);
    try {
      const res = await api<{ ok?: boolean; redirect?: string }>("/api/auth/signup", {
        json: {
          name: name.trim(),
          email: email.trim(),
          password,
          orgName: invitation ? undefined : orgName.trim() || undefined,
          inviteToken: invite ?? undefined,
        },
        redirectOn401: false,
      });
      const to = res?.redirect && res.redirect.startsWith("/") && !res.redirect.startsWith("//") ? res.redirect : "/app";
      window.location.assign(to);
    } catch (err) {
      setBusy(false);
      setError(errorMessage(err));
    }
  }

  const joining = inviteState === "ok" && invitation;

  return (
    <div>
      <AuthHeading title={joining ? `Alătură-te echipei ${invitation.orgName}` : "Creează cont"}>
        {joining ? (
          <>
            {invitation.inviterName} te-a invitat ca{" "}
            <span className="text-text">{roleLabel(invitation.role).toLowerCase()}</span>.
            Creează-ți contul ca să intri.
          </>
        ) : (
          "14 zile Pro gratuit, fără card. Trimite primul document la semnat în câteva minute."
        )}
      </AuthHeading>

      {inviteState === "loading" && (
        <div className="mb-5 flex flex-col gap-2" aria-busy="true">
          <Skeleton height={14} width="70%" />
          <Skeleton height={12} width="45%" />
        </div>
      )}
      {inviteState === "invalid" && (
        <Message tone="warn" className="mb-5" title="Invitația nu mai e valabilă">
          Poate a expirat sau a fost deja folosită. Poți crea totuși un cont, iar cine te-a invitat îți poate trimite o
          invitație nouă.
        </Message>
      )}
      {plan && !joining && plan.id !== "pro" && (
        <Message tone="info" className="mb-5">
          Ai ales planul <span className="font-semibold">{plan.name}</span>. Începi cu 14 zile Pro gratuit; activezi{" "}
          {plan.name} oricând din Abonament.
        </Message>
      )}

      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <Field
          id="signup-name"
          label="Nume și prenume"
          name="name"
          autoComplete="name"
          autoFocus
          value={name}
          error={errors.name}
          onChange={(e) => {
            setName(e.target.value);
            if (errors.name) setErrors((x) => ({ ...x, name: undefined }));
          }}
        />
        {!joining && (
          <Field
            id="signup-org"
            label="Firmă"
            optional
            name="orgName"
            autoComplete="organization"
            value={orgName}
            maxLength={120}
            onChange={(e) => setOrgName(e.target.value)}
            hint="Apare pe invitațiile primite de semnatari. O poți schimba oricând."
          />
        )}
        <Field
          id="signup-email"
          label="Email de serviciu"
          name="email"
          type="email"
          autoComplete="email"
          placeholder="nume@firma.ro"
          value={email}
          error={errors.email}
          onChange={(e) => {
            setEmail(e.target.value);
            if (errors.email) setErrors((x) => ({ ...x, email: undefined }));
          }}
        />
        <div>
          <Field
            id="signup-password"
            label="Parolă"
            name="password"
            type="password"
            revealable
            autoComplete="new-password"
            value={password}
            error={errors.password}
            aria-describedby="signup-password-strength"
            onChange={(e) => {
              setPassword(e.target.value);
              if (errors.password) setErrors((x) => ({ ...x, password: undefined }));
            }}
          />
          <PasswordStrength id="signup-password-strength" password={password} email={email} className="mt-2.5" />
        </div>

        {error && <Message tone="error">{error}</Message>}

        <Button type="submit" variant="primary" size="lg" block loading={busy} className="mt-1">
          {joining ? "Creează cont și intră în echipă" : "Creează cont gratuit"}
        </Button>
        <p className="text-xs leading-relaxed text-muted text-pretty">
          Creând contul, ești de acord cu{" "}
          <Link href="/termeni" className="link">
            Termenii și condițiile
          </Link>{" "}
          și cu{" "}
          <Link href="/confidentialitate" className="link">
            Politica de confidențialitate
          </Link>
          .
        </p>
      </form>

      <p className="mt-6 border-t border-line pt-5 text-sm text-muted">
        Ai deja cont?{" "}
        <Link href={loginHref} className="link font-semibold">
          Intră
        </Link>
      </p>
    </div>
  );
}
