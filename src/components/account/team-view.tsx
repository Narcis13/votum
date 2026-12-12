"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { roleLabel } from "@/components/shell/roles";
import {
  Avatar,
  Badge,
  Button,
  ConfirmDialog,
  Dropdown,
  Field,
  Message,
  Modal,
  PageHeader,
  QuotaBar,
  RadioGroup,
  RelativeTime,
  Skeleton,
  Table,
  TableContainer,
  Td,
  Th,
  Tooltip,
  useToast,
  type DropdownItem,
} from "@/components/ui";
import { ApiError, api, errorMessage } from "@/lib/client/api";
import { daysUntil, formatDate, plural } from "@/lib/client/format";
import { OrgCard, type OrgData } from "./org-card";
import { LoadError, RowMenuButton, RowsSkeleton, UpgradeState } from "./shared";
import { useResource, type Resource } from "./use-resource";

type Role = "owner" | "admin" | "member";

export type Member = {
  userId: string;
  name: string;
  email: string;
  totpEnabled: boolean;
  role: Role;
  joinedAt: string;
};

type MembersResponse = {
  data: Member[];
  seats: { limit: number; used: number; members: number; pendingInvitations: number };
  teamsEnabled: boolean;
};

export type Invitation = {
  id: string;
  email: string;
  role: Role;
  invitedBy: string;
  inviterName: string | null;
  createdAt: string;
  expiresAt: string;
  expired: boolean;
};

const ROLE_TONE: Record<Role, "accent" | "pillar" | "neutral"> = { owner: "accent", admin: "pillar", member: "neutral" };

type Pending =
  | { kind: "remove"; member: Member }
  | { kind: "transfer"; member: Member }
  | { kind: "leave" }
  | { kind: "demote-self"; member: Member }
  | { kind: "revoke"; invitation: Invitation }
  | null;

export function TeamView({
  me,
  teamsEnabled: teamsFromServer,
  devInbox,
}: {
  me: { userId: string; role: Role };
  teamsEnabled: boolean;
  devInbox: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const canManage = me.role === "owner" || me.role === "admin";
  const isOwner = me.role === "owner";
  const members = useResource<MembersResponse>("/api/account/members");
  const org = useResource<{ org: OrgData }>("/api/account/org");
  const invitations = useResource<{ data: Invitation[] }>(canManage ? "/api/account/invitations" : null);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [pending, setPending] = useState<Pending>(null);
  const [busyRow, setBusyRow] = useState<string | null>(null);

  const teamsEnabled = members.data?.teamsEnabled ?? teamsFromServer;
  const seats = members.data?.seats;
  const seatsFull = seats ? seats.used >= seats.limit : false;
  const orgName = org.data?.org.name ?? "organizație";

  async function refreshAll() {
    await Promise.all([members.reload(), canManage ? invitations.reload() : Promise.resolve(undefined)]);
  }

  async function changeRole(m: Member, role: "admin" | "member") {
    setBusyRow(m.userId);
    try {
      await api(`/api/account/members/${encodeURIComponent(m.userId)}`, { method: "PATCH", json: { role } });
      members.mutate((prev) => (prev ? { ...prev, data: prev.data.map((x) => (x.userId === m.userId ? { ...x, role } : x)) } : prev));
      toast.success(`${m.name} este acum ${roleLabel(role).toLowerCase()}`);
      if (m.userId === me.userId) router.refresh();
    } catch (e) {
      toast.error("Nu am putut schimba rolul", errorMessage(e));
    } finally {
      setBusyRow(null);
    }
  }

  function memberItems(m: Member): DropdownItem[] {
    const self = m.userId === me.userId;
    const items: DropdownItem[] = [];
    const canRole = canManage && m.role !== "owner" && (isOwner || m.role !== "admin" || self);
    if (canRole && m.role === "member") {
      items.push({ label: "Fă administrator", description: "Poate gestiona echipa, API-ul și abonamentul", onSelect: () => changeRole(m, "admin") });
    }
    if (canRole && m.role === "admin") {
      items.push({
        label: "Fă membru",
        description: "Trimite și vede documentele, fără administrare",
        onSelect: () => (self ? setPending({ kind: "demote-self", member: m }) : changeRole(m, "member")),
      });
    }
    if (isOwner && !self) {
      items.push({ label: "Transferă calitatea de proprietar", onSelect: () => setPending({ kind: "transfer", member: m }) });
    }
    const canRemove = canManage && !self && m.role !== "owner" && (m.role !== "admin" || isOwner);
    if (canRemove) {
      if (items.length) items.push({ type: "separator" });
      items.push({ label: "Elimină din organizație", tone: "danger", onSelect: () => setPending({ kind: "remove", member: m }) });
    }
    if (self && m.role !== "owner") {
      if (items.length) items.push({ type: "separator" });
      items.push({ label: "Părăsește organizația", tone: "danger", onSelect: () => setPending({ kind: "leave" }) });
    }
    return items;
  }

  async function resend(inv: Invitation) {
    setBusyRow(inv.id);
    try {
      await api(`/api/account/invitations/${encodeURIComponent(inv.id)}/resend`, { method: "POST" });
      await refreshAll();
      toast.success("Invitație retrimisă", `${inv.email} · valabilă încă 7 zile`);
    } catch (e) {
      toast.error("Nu am putut retrimite invitația", errorMessage(e));
    } finally {
      setBusyRow(null);
    }
  }

  const headerAction =
    canManage && teamsEnabled ? (
      <Button variant="primary" onClick={() => setInviteOpen(true)} data-testid="invite-open">
        Invită un coleg
      </Button>
    ) : null;

  return (
    <>
      <PageHeader
        title="Echipă"
        description={`Cine trimite documente din ${org.data ? org.data.org.name : "organizația ta"} și ce poate face fiecare.`}
        actions={headerAction}
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px] xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="flex min-w-0 flex-col gap-6">
          {!teamsEnabled && (
            <UpgradeState
              title="Lucrați în echipă, din același cont"
              description="Colegii tăi trimit documente în numele organizației, cu aceleași șabloane, și vedeți cu toții statusul fiecărui plic."
              points={[
                "Invitații pe email, cu rol de administrator sau membru",
                "Documentele și șabloanele organizației, vizibile tuturor",
                "Administratorii gestionează echipa, API-ul și abonamentul",
                "Plătești per utilizator; adaugi sau scoți locuri oricând",
              ]}
              canManage={canManage}
            />
          )}

          <TableContainer
            title="Membri"
            actions={
              seats ? (
                <span className="num text-sm text-muted">{plural(seats.members, "membru", "membri")}</span>
              ) : (
                <Skeleton width={64} height={12} />
              )
            }
          >
            {members.loading ? (
              <RowsSkeleton rows={3} />
            ) : members.error && !members.data ? (
              <div className="p-4">
                <LoadError error={members.error} onRetry={members.reload} what="membrii" />
              </div>
            ) : (
              <Table stack className="max-sm:!block" data-testid="members-table">
                <thead>
                  <tr>
                    <Th>Membru</Th>
                    <Th>Rol</Th>
                    <Th>2FA</Th>
                    <Th>Alăturat</Th>
                    <Th align="right">
                      <span className="sr-only">Acțiuni</span>
                    </Th>
                  </tr>
                </thead>
                <tbody>
                  {members.data?.data.map((m) => {
                    const items = memberItems(m);
                    const self = m.userId === me.userId;
                    return (
                      <tr key={m.userId} data-testid={`member-${m.email}`}>
                        <Td primary>
                          <div className="flex min-w-0 items-center gap-2.5">
                            <Avatar name={m.name} />
                            <div className="min-w-0">
                              <div className="truncate font-semibold">
                                {m.name}
                                {self && <span className="ml-1.5 font-normal text-muted">(tu)</span>}
                              </div>
                              <div className="truncate text-xs text-muted">{m.email}</div>
                            </div>
                          </div>
                        </Td>
                        <Td label="Rol">
                          <Badge tone={ROLE_TONE[m.role]} data-testid="member-role">
                            {roleLabel(m.role)}
                          </Badge>
                        </Td>
                        <Td label="2FA">
                          {m.totpEnabled ? <Badge tone="ok">Activă</Badge> : <span className="text-sm text-faint">Inactivă</span>}
                        </Td>
                        <Td label="Alăturat" muted className="whitespace-nowrap">
                          {formatDate(m.joinedAt)}
                        </Td>
                        <Td align="right" className="w-px whitespace-nowrap max-sm:!justify-end">
                          {busyRow === m.userId ? (
                            <span className="inline-flex h-[26px] items-center px-2 text-xs text-muted">
                              <span className="spinner" aria-hidden />
                              <span className="sr-only">Se salvează</span>
                            </span>
                          ) : items.length ? (
                            <Dropdown align="end" minWidth={240} items={items} label={`Acțiuni pentru ${m.name}`} trigger={<RowMenuButton label={`Acțiuni pentru ${m.name}`} />} />
                          ) : null}
                        </Td>
                      </tr>
                    );
                  })}
                </tbody>
              </Table>
            )}
          </TableContainer>

          {canManage && (teamsEnabled || (invitations.data?.data.length ?? 0) > 0) && (
            <InvitationsCard
              resource={invitations}
              busyId={busyRow}
              devInbox={devInbox}
              teamsEnabled={teamsEnabled}
              onInvite={() => setInviteOpen(true)}
              onResend={resend}
              onRevoke={(inv) => setPending({ kind: "revoke", invitation: inv })}
            />
          )}

          {!canManage && (
            <p className="text-sm text-muted">
              Invitațiile și rolurile le gestionează proprietarul sau un administrator al organizației.
            </p>
          )}
        </div>

        <aside className="flex min-w-0 flex-col gap-6">
          {teamsEnabled && <SeatsCard data={members.data} org={org.data?.org} canManage={canManage} />}
          <OrgCard resource={org} canManage={canManage} />
          {me.role !== "owner" ? (
            <section className="card p-4">
              <h2 className="text-md font-semibold">Părăsește organizația</h2>
              <p className="mt-1 text-sm text-muted text-pretty">
                Pierzi accesul la documentele și șabloanele organizației. Ce ai trimis rămâne în organizație.
              </p>
              <Button variant="danger" size="sm" className="mt-3" onClick={() => setPending({ kind: "leave" })}>
                Părăsește organizația
              </Button>
            </section>
          ) : (members.data?.data.length ?? 0) > 1 ? (
            <p className="px-1 text-xs text-muted text-pretty">
              Ești proprietarul organizației. Ca să o părăsești, transferă mai întâi calitatea de proprietar altui membru (meniul Acțiuni din listă).
            </p>
          ) : null}
        </aside>
      </div>

      <InviteModal
        open={inviteOpen}
        onClose={() => setInviteOpen(false)}
        seatsFull={seatsFull}
        seats={seats}
        devInbox={devInbox}
        onInvited={async () => {
          await refreshAll();
        }}
      />

      <ConfirmDialog
        open={pending?.kind === "remove"}
        onClose={() => setPending(null)}
        title={pending?.kind === "remove" ? `Elimini pe ${pending.member.name}?` : ""}
        description="Pierde imediat accesul la documentele și șabloanele organizației, iar cheile API create de el sunt revocate. Plicurile trimise de el rămân."
        confirmLabel="Elimină"
        onConfirm={async () => {
          if (pending?.kind !== "remove") return;
          await api(`/api/account/members/${encodeURIComponent(pending.member.userId)}`, { method: "DELETE" });
          toast.success(`${pending.member.name} a fost eliminat din organizație`);
          await refreshAll();
        }}
      />

      <ConfirmDialog
        open={pending?.kind === "transfer"}
        onClose={() => setPending(null)}
        title={pending?.kind === "transfer" ? `Transferi organizația către ${pending.member.name}?` : ""}
        description={
          pending?.kind === "transfer"
            ? `${pending.member.name} devine proprietar: poate elimina administratori și poate transfera din nou organizația. Tu devii administrator. Doar noul proprietar poate inversa transferul.`
            : undefined
        }
        confirmLabel="Transferă"
        confirmText={orgName}
        onConfirm={async () => {
          if (pending?.kind !== "transfer") return;
          await api("/api/account/org/transfer", { json: { userId: pending.member.userId } });
          toast.success(`${pending.member.name} este noul proprietar`);
          // rolul meu s-a schimbat: reîncarcă pagina (shell + drepturi)
          router.refresh();
          await refreshAll();
        }}
      />

      <ConfirmDialog
        open={pending?.kind === "demote-self"}
        onClose={() => setPending(null)}
        title="Renunți la rolul de administrator?"
        description="Nu vei mai putea gestiona echipa, cheile API, webhook-urile sau abonamentul. Doar proprietarul îți poate reda rolul."
        confirmLabel="Devin membru"
        onConfirm={async () => {
          if (pending?.kind !== "demote-self") return;
          await api(`/api/account/members/${encodeURIComponent(pending.member.userId)}`, { method: "PATCH", json: { role: "member" } });
          window.location.reload();
        }}
      />

      <ConfirmDialog
        open={pending?.kind === "leave"}
        onClose={() => setPending(null)}
        title={`Părăsești ${orgName}?`}
        description="Pierzi accesul la documentele și șabloanele organizației. Revii doar dacă te invită din nou un administrator."
        confirmLabel="Părăsește"
        onConfirm={async () => {
          await api("/api/account/org/leave", { method: "POST" });
          router.replace("/app");
          router.refresh();
        }}
      />

      <ConfirmDialog
        open={pending?.kind === "revoke"}
        onClose={() => setPending(null)}
        title="Retragi invitația?"
        description={pending?.kind === "revoke" ? `Linkul trimis către ${pending.invitation.email} nu va mai funcționa, iar locul se eliberează.` : undefined}
        confirmLabel="Retrage invitația"
        onConfirm={async () => {
          if (pending?.kind !== "revoke") return;
          await api(`/api/account/invitations/${encodeURIComponent(pending.invitation.id)}`, { method: "DELETE" });
          toast.success("Invitație retrasă", pending.invitation.email);
          await refreshAll();
        }}
      />
    </>
  );
}

/* ------------------------------------------------------------------ locuri */

function SeatsCard({ data, org, canManage }: { data?: MembersResponse; org?: OrgData; canManage: boolean }) {
  if (!data) {
    return (
      <section className="card flex flex-col gap-3 p-4" aria-busy="true" aria-label="Se încarcă locurile">
        <Skeleton width="35%" height={14} />
        <Skeleton height={4} rounded="full" />
        <Skeleton width="70%" height={11} />
      </section>
    );
  }
  const { seats } = data;
  const full = seats.used >= seats.limit;
  const trial = org?.planStatus === "trialing";
  return (
    <section className="card p-4" aria-label="Locuri">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-md font-semibold">Locuri</h2>
        <span className="num text-sm">
          <span className="font-semibold">{seats.used}</span>
          <span className="text-muted"> / {seats.limit}</span>
        </span>
      </div>
      <QuotaBar value={seats.used} max={seats.limit} valueLabel="" className="mt-2.5" />
      <p className="mt-2 text-xs text-muted">
        {plural(seats.members, "membru", "membri")} · {plural(seats.pendingInvitations, "invitație în așteptare", "invitații în așteptare")}
      </p>
      {trial && <p className="mt-1 text-xs text-muted">În perioada de probă ai până la 5 locuri.</p>}
      {full && data.teamsEnabled && (
        <p className="mt-2 text-xs text-warn">Toate locurile sunt ocupate. Ca să inviți pe altcineva, mărește numărul de locuri.</p>
      )}
      {canManage && (
        <Link href="/app/settings/billing" className="link mt-3 inline-block text-sm font-semibold">
          {data.teamsEnabled ? "Schimbă numărul de locuri" : "Vezi planurile"} <span aria-hidden>→</span>
        </Link>
      )}
    </section>
  );
}

/* ------------------------------------------------------------- invitații */

function InvitationsCard({
  resource,
  busyId,
  devInbox,
  teamsEnabled,
  onInvite,
  onResend,
  onRevoke,
}: {
  resource: Resource<{ data: Invitation[] }>;
  busyId: string | null;
  devInbox: boolean;
  teamsEnabled: boolean;
  onInvite: () => void;
  onResend: (inv: Invitation) => void;
  onRevoke: (inv: Invitation) => void;
}) {
  const list = resource.data?.data ?? [];
  return (
    <TableContainer
      title="Invitații în așteptare"
      actions={
        teamsEnabled && list.length > 0 ? (
          <Button size="sm" onClick={onInvite}>
            Invită
          </Button>
        ) : undefined
      }
    >
      {resource.loading ? (
        <RowsSkeleton rows={1} />
      ) : resource.error && !resource.data ? (
        <div className="p-4">
          <LoadError error={resource.error} onRetry={resource.reload} what="invitațiile" />
        </div>
      ) : list.length === 0 ? (
        <div className="flex flex-col items-start gap-1 px-4 py-6 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
          <p className="text-sm text-muted">
            Nicio invitație în așteptare. Colegii primesc un link pe email, valabil 7 zile.
          </p>
          {teamsEnabled && (
            <Button size="sm" onClick={onInvite} className="flex-none">
              Invită un coleg
            </Button>
          )}
        </div>
      ) : (
        <ul className="divide-y divide-line" data-testid="invitations">
          {list.map((inv) => {
            const left = daysUntil(inv.expiresAt);
            return (
              <li key={inv.id} className="flex flex-col gap-2.5 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4" data-testid={`invitation-${inv.email}`}>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="truncate font-semibold">{inv.email}</span>
                    <Badge tone={ROLE_TONE[inv.role]}>{roleLabel(inv.role)}</Badge>
                    {inv.expired && <Badge tone="warn">Expirată</Badge>}
                  </div>
                  <div className="mt-0.5 flex flex-wrap gap-x-1.5 text-xs text-muted">
                    <span>
                      invitat{inv.inviterName ? ` de ${inv.inviterName}` : ""} <RelativeTime date={inv.createdAt} />
                    </span>
                    <span aria-hidden>·</span>
                    <span className={inv.expired ? "text-warn" : undefined}>
                      {inv.expired ? `a expirat pe ${formatDate(inv.expiresAt, { withYear: false })}` : left <= 1 ? "expiră mâine" : `expiră în ${plural(left, "zi", "zile")}`}
                    </span>
                  </div>
                </div>
                <div className="flex flex-none flex-wrap items-center gap-1.5">
                  {devInbox && (
                    <Tooltip content="Linkul de invitație, în mesajul înregistrat">
                      <Button size="sm" variant="ghost" href={`/app/outbox?kind=team_invite&recipient=${encodeURIComponent(inv.email)}`}>
                        Vezi emailul
                      </Button>
                    </Tooltip>
                  )}
                  <Button size="sm" onClick={() => onResend(inv)} loading={busyId === inv.id} disabled={!teamsEnabled}>
                    {inv.expired ? "Trimite din nou" : "Retrimite"}
                  </Button>
                  <Button size="sm" variant="ghost" className="hover:!text-danger" onClick={() => onRevoke(inv)}>
                    Retrage
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </TableContainer>
  );
}

/* ------------------------------------------------------------- invitare */

function InviteModal({
  open,
  onClose,
  seatsFull,
  seats,
  devInbox,
  onInvited,
}: {
  open: boolean;
  onClose: () => void;
  seatsFull: boolean;
  seats?: MembersResponse["seats"];
  devInbox: boolean;
  onInvited: () => Promise<void>;
}) {
  const toast = useToast();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"member" | "admin">("member");
  const [error, setError] = useState<{ email?: string; form?: string; planLimit?: boolean }>({});
  const [busy, setBusy] = useState(false);
  const emailRef = useRef<HTMLInputElement>(null);

  function close() {
    if (busy) return;
    setEmail("");
    setRole("member");
    setError({});
    onClose();
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    const value = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
      setError({ email: "Introdu o adresă de email validă." });
      emailRef.current?.focus();
      return;
    }
    setBusy(true);
    setError({});
    try {
      await api("/api/account/invitations", { json: { email: value, role } });
      setBusy(false);
      setEmail("");
      setRole("member");
      onClose();
      toast.show({
        tone: "ok",
        title: "Invitație trimisă",
        description: `${value} primește un link valabil 7 zile.`,
        action: devInbox
          ? { label: "Vezi emailul", onClick: () => router.push(`/app/outbox?kind=team_invite&recipient=${encodeURIComponent(value)}`) }
          : undefined,
      });
      await onInvited();
    } catch (err) {
      setBusy(false);
      const msg = errorMessage(err);
      if (err instanceof ApiError && err.isPlanLimit) setError({ form: msg, planLimit: true });
      else if (err instanceof ApiError && (err.status === 409 || /email/i.test(msg))) setError({ email: msg.replace(/^email:\s*/, "") });
      else setError({ form: msg });
    }
  }

  return (
    <Modal
      open={open}
      onClose={close}
      dismissible={!busy}
      title="Invită un coleg"
      description="Primește pe email un link prin care își creează contul sau intră cu contul existent."
      initialFocusRef={emailRef}
      footer={
        <>
          <Button onClick={close} disabled={busy}>
            Anulează
          </Button>
          <Button type="submit" form="invite-form" variant="primary" loading={busy} disabled={seatsFull}>
            Trimite invitația
          </Button>
        </>
      }
    >
      <form id="invite-form" onSubmit={submit} noValidate className="flex flex-col gap-4">
        {seatsFull && seats && (
          <Message
            tone="warn"
            title={`Toate cele ${seats.limit} locuri sunt ocupate`}
            action={
              <Button size="sm" href="/app/settings/billing">
                Adaugă locuri
              </Button>
            }
          >
            Membrii și invitațiile în așteptare ocupă câte un loc.
          </Message>
        )}
        <Field
          ref={emailRef}
          label="Email"
          type="email"
          name="invite-email"
          autoComplete="off"
          placeholder="coleg@firma.ro"
          value={email}
          error={error.email}
          onChange={(e) => {
            setEmail(e.target.value);
            if (error.email) setError({});
          }}
        />
        <RadioGroup
          name="invite-role"
          label="Rol"
          variant="cards"
          value={role}
          onValueChange={(v) => setRole(v as "member" | "admin")}
          options={[
            { value: "member", label: "Membru", description: "Trimite documente și vede documentele și șabloanele organizației." },
            { value: "admin", label: "Administrator", description: "În plus: invită colegi, gestionează cheile API, webhook-urile și abonamentul." },
          ]}
        />
        {error.form && (
          <Message
            tone={error.planLimit ? "warn" : "error"}
            action={
              error.planLimit ? (
                <Button size="sm" href="/app/settings/billing">
                  Vezi abonamentul
                </Button>
              ) : undefined
            }
          >
            {error.form}
          </Message>
        )}
      </form>
    </Modal>
  );
}
