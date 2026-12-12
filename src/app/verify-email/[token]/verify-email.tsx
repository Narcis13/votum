"use client";

import { useEffect, useRef, useState } from "react";
import { AuthHeading } from "@/components/shell/auth-frame";
import { Button, Message, Spinner } from "@/components/ui";
import { api, errorMessage } from "@/lib/client/api";

type State = { kind: "verifying" } | { kind: "ok" } | { kind: "error"; message: string };

export function VerifyEmail({ token, signedIn }: { token: string; signedIn: boolean }) {
  const [state, setState] = useState<State>({ kind: "verifying" });
  const started = useRef(false);

  useEffect(() => {
    // Tokenul e de unică folosință: un singur apel, chiar și în StrictMode.
    if (started.current) return;
    started.current = true;
    api("/api/auth/verify-email", { json: { token }, redirectOn401: false })
      .then(() => setState({ kind: "ok" }))
      .catch((e) => setState({ kind: "error", message: errorMessage(e) }));
  }, [token]);

  if (state.kind === "verifying") {
    return (
      <div aria-live="polite">
        <AuthHeading title="Confirmăm adresa de email…">Durează o clipă.</AuthHeading>
        <div className="flex items-center gap-2.5 text-muted">
          <Spinner size="md" />
          <span>Se verifică linkul</span>
        </div>
      </div>
    );
  }

  if (state.kind === "ok") {
    return (
      <div aria-live="polite">
        <AuthHeading title="Adresa de email e confirmată">
          Mulțumim. De acum primești pe această adresă notificările despre documentele tale.
        </AuthHeading>
        <Button href={signedIn ? "/app" : "/login?next=%2Fapp"} variant="primary" size="lg" block>
          {signedIn ? "Mergi la documente" : "Intră în cont"}
        </Button>
      </div>
    );
  }

  return (
    <div aria-live="polite">
      <AuthHeading title="Linkul nu a funcționat">
        Linkul de confirmare a expirat sau a fost deja folosit. Poți cere unul nou din Profil și securitate.
      </AuthHeading>
      <Message tone="error" className="mb-5">
        {state.message}
      </Message>
      <div className="flex flex-wrap gap-2">
        <Button href={signedIn ? "/app/settings" : "/login?next=%2Fapp%2Fsettings"} variant="primary" size="lg">
          {signedIn ? "Profil și securitate" : "Intră în cont"}
        </Button>
        <Button href="/" variant="ghost" size="lg">
          Pagina principală
        </Button>
      </div>
    </div>
  );
}
