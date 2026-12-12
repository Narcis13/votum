"use client";

import { Skeleton } from "@/components/ui";
import { PasswordCard } from "./password-card";
import { ProfileCard, type MeUser } from "./profile-card";
import { SessionsCard, type SessionRow } from "./sessions-card";
import { LoadError, SettingsRow } from "./shared";
import { TwoFactorCard } from "./two-factor";
import { useResource } from "./use-resource";

type Me = { user: MeUser };

function CardSkeleton({ height = 160 }: { height?: number }) {
  return (
    <div className="card flex flex-col gap-3 p-4" style={{ minHeight: height }} aria-busy="true" aria-label="Se încarcă">
      <Skeleton width="30%" height={11} />
      <Skeleton height={36} rounded="md" />
      <Skeleton width="45%" height={11} />
      <Skeleton height={36} rounded="md" />
    </div>
  );
}

/** /app/settings — profil, parolă, 2FA, sesiuni. */
export function SettingsView({ devInbox }: { devInbox: boolean }) {
  const me = useResource<Me>("/api/account/me");
  const sessions = useResource<{ data: SessionRow[] }>("/api/account/sessions");
  const user = me.data?.user;

  if (me.error && !user) {
    return <LoadError error={me.error} onRetry={me.reload} what="profilul" />;
  }

  return (
    <div className="flex flex-col gap-8">
      <SettingsRow id="profil" title="Profil" description="Numele apare ca expeditor în emailurile trimise semnatarilor.">
        {user ? (
          <ProfileCard user={user} devInbox={devInbox} onSaved={(u) => me.mutate((prev) => (prev ? { ...prev, user: u } : prev))} />
        ) : (
          <CardSkeleton height={226} />
        )}
      </SettingsRow>

      <SettingsRow id="parola" title="Parolă" description="Cel puțin 8 caractere, cu litere și cifre. Schimbarea închide celelalte sesiuni.">
        {user ? <PasswordCard email={user.email} onChanged={() => void sessions.reload()} /> : <CardSkeleton height={262} />}
      </SettingsRow>

      <SettingsRow
        id="2fa"
        title="Verificare în doi pași"
        description="Un cod din aplicația de autentificare, cerut la fiecare intrare în cont. Recomandat pentru administratori."
      >
        {user ? (
          <TwoFactorCard
            email={user.email}
            enabled={user.totpEnabled}
            onChange={(enabled) => me.mutate((prev) => (prev ? { ...prev, user: { ...prev.user, totpEnabled: enabled } } : prev))}
          />
        ) : (
          <CardSkeleton height={96} />
        )}
      </SettingsRow>

      <SettingsRow id="sesiuni" title="Sesiuni active" description="Dispozitivele autentificate în contul tău. Închide orice sesiune pe care nu o recunoști.">
        <SessionsCard resource={sessions} />
      </SettingsRow>
    </div>
  );
}
