"use client";

import { useEffect, useState } from "react";
import { AuthHeading } from "@/components/shell/auth-frame";
import { roleLabel } from "@/components/shell/roles";
import { Button, DescriptionList, Message, Skeleton } from "@/components/ui";
import { ApiError, api, errorMessage } from "@/lib/client/api";

type Invitation = { orgName: string; email: string; role: string; inviterName: string; hasAccount: boolean };

type State =
  | { kind: "loading" }
  | { kind: "ok"; inv: Invitation }
  | { kind: "invalid"; message: string; gone: boolean };

export function InviteView({ token, viewer }: { token: string; viewer: { name: string; email: string } | null }) {
  const [state, setState] = useState<State>({ kind: "loading" });
  const [busy, setBusy] = useState(false);
  const [acceptError, setAcceptError] = useState<string | null>(null);
  const path = `/invite/${encodeURIComponent(token)}`;

  useEffect(() => {
    const ctrl = new AbortController();
    api<Invitation>(`/api/invitations/${encodeURIComponent(token)}`, { signal: ctrl.signal, redirectOn401: false })
      .then((inv) => setState({ kind: "ok", inv }))
      .catch((e) => {
        if (e instanceof DOMException && e.name === "AbortError") return;
        const gone = e instanceof ApiError && [400, 404, 410].includes(e.status);
        setState({ kind: "invalid", message: errorMessage(e), gone });
      });
    return () => ctrl.abort();
  }, [token]);

  async function accept() {
    setBusy(true);
    setAcceptError(null);
    try {
      await api(`/api/invitations/${encodeURIComponent(token)}`, { method: "POST", redirectOn401: false });
      window.location.assign("/app");
    } catch (e) {
      setBusy(false);
      setAcceptError(errorMessage(e));
    }
  }

  async function switchAccount() {
    try {
      await api("/api/auth/logout", { method: "POST", redirectOn401: false });
    } finally {
      window.location.assign(`/login?next=${encodeURIComponent(path)}`);
    }
  }

  if (state.kind === "loading") {
    return (
      <div aria-busy="true" aria-label="Se încarcă invitația">
        <Skeleton width={80} height={11} />
        <Skeleton width="85%" height={24} className="mt-3" />
        <Skeleton width="60%" height={14} className="mt-3" />
        <div className="mt-8 flex flex-col gap-3">
          <Skeleton height={13} />
          <Skeleton height={13} />
          <Skeleton height={13} width="70%" />
        </div>
        <Skeleton height={40} className="mt-8" rounded="md" />
      </div>
    );
  }

  if (state.kind === "invalid") {
    return (
      <div>
        <AuthHeading title={state.gone ? "Invitația nu mai e valabilă" : "Nu am putut încărca invitația"}>
          {state.gone
            ? "A expirat, a fost retrasă sau a fost deja acceptată. Cere-i persoanei care te-a invitat să trimită una nouă."
            : state.message}
        </AuthHeading>
        <div className="flex flex-wrap gap-2">
          <Button href={viewer ? "/app" : "/login"} variant="primary" size="lg">
            {viewer ? "Mergi la documente" : "Intră în cont"}
          </Button>
          {!state.gone && (
            <Button size="lg" variant="ghost" onClick={() => window.location.reload()}>
              Reîncearcă
            </Button>
          )}
        </div>
      </div>
    );
  }

  const { inv } = state;
  const mismatch = viewer && inv.email && viewer.email.toLowerCase() !== inv.email.toLowerCase();

  return (
    <div>
      <div className="eyebrow mb-2">Invitație</div>
      <AuthHeading title={`Alătură-te echipei ${inv.orgName}`}>
        {inv.inviterName} te-a invitat în DeAcord ca {roleLabel(inv.role).toLowerCase()}.
      </AuthHeading>

      <DescriptionList
        className="mb-7 rounded-lg border border-line bg-elev px-4 py-3"
        termWidth="sm"
        items={[
          { term: "Organizație", detail: <span className="font-semibold">{inv.orgName}</span> },
          { term: "Rol", detail: roleLabel(inv.role) },
          { term: "Invitație pentru", detail: inv.email },
        ]}
      />

      {viewer ? (
        <div className="flex flex-col gap-4">
          {mismatch ? (
            <Message tone="warn" title="Ești autentificat cu alt cont">
              Contul curent este {viewer.email}, iar invitația a fost trimisă pentru {inv.email}.
            </Message>
          ) : (
            <p className="text-sm text-muted">
              Ești autentificat ca <span className="text-text">{viewer.email}</span>.
            </p>
          )}
          {acceptError && <Message tone="error">{acceptError}</Message>}
          <Button variant="primary" size="lg" block loading={busy} onClick={accept}>
            Acceptă invitația
          </Button>
          <button
            type="button"
            onClick={switchAccount}
            className="cursor-pointer self-start text-sm text-muted transition-colors duration-[120ms] hover:text-text"
          >
            Intră cu alt cont
          </button>
        </div>
      ) : inv.hasAccount ? (
        <div className="flex flex-col gap-3">
          <Button href={`/login?next=${encodeURIComponent(path)}`} variant="primary" size="lg" block>
            Intră în cont pentru a accepta
          </Button>
          <p className="text-sm text-muted">
            Există deja un cont DeAcord pentru {inv.email}. După autentificare revii aici.
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <Button href={`/signup?invite=${encodeURIComponent(token)}`} variant="primary" size="lg" block>
            Creează cont și acceptă
          </Button>
          <Button href={`/login?next=${encodeURIComponent(path)}`} size="lg" block variant="ghost">
            Am deja cont
          </Button>
        </div>
      )}
    </div>
  );
}
