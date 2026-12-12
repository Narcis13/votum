/**
 * Organizații și echipe: setări, membri, invitații, roluri, transfer de proprietate.
 * Fără next/headers — rutele trimit contextul (testabil).
 */
import { and, eq, gt, isNull } from "drizzle-orm";
import { getDb, schema } from "./db";
import { id } from "./ids";
import { hashToken, randomToken } from "./crypto";
import { appUrl } from "./paths";
import { renderEmail, sendMessage } from "./notify";
import {
  ApiError,
  ensureUserHasOrg,
  planLimit,
  requireAdmin,
  requireFeature,
  requireOwner,
  type AuthContext,
  type Organization,
  type Role,
} from "./auth";
import { memberCount, pendingInvitationCount, seatLimit } from "./usage";

export const INVITE_TTL_MS = 7 * 86400000;

/* ----------------------------------------------------------------- setări */

export function serializeOrg(org: Organization) {
  return {
    id: org.id,
    name: org.name,
    cui: org.cui,
    address: org.address,
    plan: org.plan,
    planStatus: org.planStatus,
    billingCycle: org.billingCycle,
    seats: org.seats,
    trialEndsAt: org.trialEndsAt?.toISOString() ?? null,
    currentPeriodEnd: org.currentPeriodEnd?.toISOString() ?? null,
    defaultReminderDays: org.defaultReminderDays,
  };
}

export function getOrg(orgId: string) {
  const org = getDb().select().from(schema.organizations).where(eq(schema.organizations.id, orgId)).get();
  if (!org) throw new ApiError(404, "Organizația nu există");
  return org;
}

export function updateOrgSettings(
  ctx: AuthContext,
  patch: { name?: string; cui?: string | null; address?: string | null; defaultReminderDays?: number },
) {
  requireAdmin(ctx);
  const set: Partial<typeof schema.organizations.$inferInsert> = {};
  if (patch.name !== undefined) set.name = patch.name.trim();
  if (patch.cui !== undefined) set.cui = patch.cui?.trim() || null;
  if (patch.address !== undefined) set.address = patch.address?.trim() || null;
  if (patch.defaultReminderDays !== undefined) set.defaultReminderDays = patch.defaultReminderDays;
  if (Object.keys(set).length) {
    getDb().update(schema.organizations).set(set).where(eq(schema.organizations.id, ctx.org.id)).run();
  }
  return getOrg(ctx.org.id);
}

/* ------------------------------------------------------------------ membri */

export function listMembers(orgId: string) {
  return getDb()
    .select({
      userId: schema.users.id,
      name: schema.users.name,
      email: schema.users.email,
      totpEnabled: schema.users.totpEnabled,
      role: schema.memberships.role,
      joinedAt: schema.memberships.createdAt,
    })
    .from(schema.memberships)
    .innerJoin(schema.users, eq(schema.users.id, schema.memberships.userId))
    .where(eq(schema.memberships.orgId, orgId))
    .all()
    .map((m) => ({ ...m, role: m.role as Role, joinedAt: m.joinedAt.toISOString() }))
    .sort((a, b) => roleRank(a.role) - roleRank(b.role) || a.joinedAt.localeCompare(b.joinedAt));
}

function roleRank(r: Role) {
  return r === "owner" ? 0 : r === "admin" ? 1 : 2;
}

export function listUserOrgs(userId: string) {
  return getDb()
    .select({ id: schema.organizations.id, name: schema.organizations.name, role: schema.memberships.role })
    .from(schema.memberships)
    .innerJoin(schema.organizations, eq(schema.organizations.id, schema.memberships.orgId))
    .where(eq(schema.memberships.userId, userId))
    .all()
    .map((o) => ({ ...o, role: o.role as Role }));
}

function getMembership(orgId: string, userId: string) {
  return (
    getDb()
      .select()
      .from(schema.memberships)
      .where(and(eq(schema.memberships.orgId, orgId), eq(schema.memberships.userId, userId)))
      .get() ?? null
  );
}

export function changeMemberRole(ctx: AuthContext, userId: string, role: "admin" | "member") {
  requireAdmin(ctx);
  const m = getMembership(ctx.org.id, userId);
  if (!m) throw new ApiError(404, "Membrul nu există în această organizație");
  if (m.role === "owner") {
    throw new ApiError(400, "Rolul proprietarului nu poate fi schimbat. Folosește transferul de proprietate.");
  }
  if (ctx.role !== "owner" && m.role === "admin" && userId !== ctx.user.id) {
    throw new ApiError(403, "Doar proprietarul poate schimba rolul unui administrator");
  }
  getDb().update(schema.memberships).set({ role }).where(eq(schema.memberships.id, m.id)).run();
}

function detachUser(orgId: string, userId: string) {
  const db = getDb();
  db.transaction((tx) => {
    tx.delete(schema.memberships)
      .where(and(eq(schema.memberships.orgId, orgId), eq(schema.memberships.userId, userId)))
      .run();
    // cheile API ale utilizatorului în această organizație nu mai au sens
    tx.update(schema.apiKeys)
      .set({ revokedAt: new Date() })
      .where(
        and(
          eq(schema.apiKeys.orgId, orgId),
          eq(schema.apiKeys.userId, userId),
          isNull(schema.apiKeys.revokedAt),
        ),
      )
      .run();
  });
  const fallbackOrg = ensureUserHasOrg(userId);
  // sesiunile care aveau organizația activă = cea părăsită trec pe alta
  db.update(schema.sessions)
    .set({ orgId: fallbackOrg })
    .where(and(eq(schema.sessions.userId, userId), eq(schema.sessions.orgId, orgId)))
    .run();
  return fallbackOrg;
}

export function removeMember(ctx: AuthContext, userId: string) {
  requireAdmin(ctx);
  if (userId === ctx.user.id) {
    throw new ApiError(400, "Nu te poți elimina singur. Folosește „Părăsește organizația”.");
  }
  const m = getMembership(ctx.org.id, userId);
  if (!m) throw new ApiError(404, "Membrul nu există în această organizație");
  if (m.role === "owner") throw new ApiError(400, "Proprietarul organizației nu poate fi eliminat");
  if (m.role === "admin" && ctx.role !== "owner") {
    throw new ApiError(403, "Doar proprietarul poate elimina un administrator");
  }
  detachUser(ctx.org.id, userId);
}

/** Părăsește organizația curentă. Întoarce organizația în care rămâne utilizatorul. */
export function leaveOrg(ctx: AuthContext) {
  if (ctx.role === "owner") {
    throw new ApiError(
      400,
      "Ești proprietarul organizației. Transferă mai întâi calitatea de proprietar altui membru.",
    );
  }
  return detachUser(ctx.org.id, ctx.user.id);
}

export function transferOwnership(ctx: AuthContext, toUserId: string) {
  requireOwner(ctx);
  if (toUserId === ctx.user.id) throw new ApiError(400, "Ești deja proprietarul organizației");
  const target = getMembership(ctx.org.id, toUserId);
  if (!target) throw new ApiError(404, "Membrul nu există în această organizație");
  const db = getDb();
  db.transaction((tx) => {
    tx.update(schema.memberships).set({ role: "owner" }).where(eq(schema.memberships.id, target.id)).run();
    tx.update(schema.memberships)
      .set({ role: "admin" })
      .where(and(eq(schema.memberships.orgId, ctx.org.id), eq(schema.memberships.userId, ctx.user.id)))
      .run();
  });
}

/* ------------------------------------------------------------- invitații */

/** Verifică dacă mai există un loc liber pentru un membru / o invitație nouă. */
export function assertSeatAvailable(org: Organization, opts: { includePending?: boolean } = {}) {
  const limit = seatLimit(org);
  const used = memberCount(org.id) + (opts.includePending === false ? 0 : pendingInvitationCount(org.id));
  if (used + 1 > limit) {
    throw planLimit(
      org.planStatus === "trialing"
        ? `În perioada de probă poți avea cel mult ${limit} membri (inclusiv invitațiile în așteptare).`
        : `Ai folosit toate cele ${limit} locuri din abonament (membri + invitații în așteptare). Mărește numărul de locuri din Facturare.`,
    );
  }
}

function serializeInvitation(inv: typeof schema.invitations.$inferSelect, inviterName?: string | null) {
  return {
    id: inv.id,
    email: inv.email,
    role: inv.role as Role,
    invitedBy: inv.invitedBy,
    inviterName: inviterName ?? null,
    createdAt: inv.createdAt.toISOString(),
    expiresAt: inv.expiresAt.toISOString(),
    expired: inv.expiresAt.getTime() < Date.now(),
  };
}

export function listPendingInvitations(orgId: string) {
  return getDb()
    .select({ inv: schema.invitations, inviterName: schema.users.name })
    .from(schema.invitations)
    .leftJoin(schema.users, eq(schema.users.id, schema.invitations.invitedBy))
    .where(
      and(
        eq(schema.invitations.orgId, orgId),
        isNull(schema.invitations.acceptedAt),
        isNull(schema.invitations.revokedAt),
      ),
    )
    .all()
    .map((r) => serializeInvitation(r.inv, r.inviterName))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

async function sendInviteEmail(org: Organization, inviterName: string, email: string, role: string, token: string) {
  const url = `${appUrl()}/invite/${token}`;
  const { html, text } = renderEmail({
    heading: `Ai fost invitat în ${org.name}`,
    paragraphs: [
      `${inviterName} te-a invitat să te alături organizației „${org.name}” pe DeAcord, unde echipa trimite și urmărește documentele de semnat.`,
    ],
    facts: [
      ["Organizație", org.name],
      ["Rol", role === "admin" ? "Administrator" : "Membru"],
    ],
    cta: { label: "Acceptă invitația", url },
    note: "Invitația este valabilă 7 zile. Dacă nu te aștepți la acest mesaj, îl poți ignora.",
  });
  return sendMessage({
    orgId: org.id,
    channel: "email",
    kind: "team_invite",
    to: email,
    subject: `${inviterName} te invită în ${org.name} · DeAcord`,
    html,
    text,
  });
}

export async function inviteMember(ctx: AuthContext, input: { email: string; role: "admin" | "member" }) {
  requireAdmin(ctx);
  requireFeature(ctx, "teams");
  const email = input.email.trim().toLowerCase();
  const db = getDb();
  const existingUser = db.select().from(schema.users).where(eq(schema.users.email, email)).get();
  if (existingUser && getMembership(ctx.org.id, existingUser.id)) {
    throw new ApiError(409, "Această persoană este deja membră a organizației");
  }
  const pending = db
    .select()
    .from(schema.invitations)
    .where(
      and(
        eq(schema.invitations.orgId, ctx.org.id),
        eq(schema.invitations.email, email),
        isNull(schema.invitations.acceptedAt),
        isNull(schema.invitations.revokedAt),
        gt(schema.invitations.expiresAt, new Date()),
      ),
    )
    .get();
  if (pending) {
    throw new ApiError(409, "Există deja o invitație activă pentru această adresă. O poți retrimite din listă.");
  }
  assertSeatAvailable(ctx.org);
  const token = randomToken(24);
  const now = new Date();
  const invitationId = id("inv");
  db.insert(schema.invitations)
    .values({
      id: invitationId,
      orgId: ctx.org.id,
      email,
      role: input.role,
      token: hashToken(token),
      invitedBy: ctx.user.id,
      createdAt: now,
      expiresAt: new Date(now.getTime() + INVITE_TTL_MS),
    })
    .run();
  await sendInviteEmail(ctx.org, ctx.user.name, email, input.role, token);
  const inv = db.select().from(schema.invitations).where(eq(schema.invitations.id, invitationId)).get()!;
  return { invitation: serializeInvitation(inv, ctx.user.name), token };
}

function getOrgInvitation(orgId: string, invitationId: string) {
  const inv = getDb()
    .select()
    .from(schema.invitations)
    .where(and(eq(schema.invitations.id, invitationId), eq(schema.invitations.orgId, orgId)))
    .get();
  if (!inv) throw new ApiError(404, "Invitația nu există");
  return inv;
}

export function revokeInvitation(ctx: AuthContext, invitationId: string) {
  requireAdmin(ctx);
  const inv = getOrgInvitation(ctx.org.id, invitationId);
  if (inv.acceptedAt) throw new ApiError(400, "Invitația a fost deja acceptată");
  if (!inv.revokedAt) {
    getDb()
      .update(schema.invitations)
      .set({ revokedAt: new Date() })
      .where(eq(schema.invitations.id, inv.id))
      .run();
  }
}

/** Retrimite invitația cu un token nou și încă 7 zile de valabilitate. */
export async function resendInvitation(ctx: AuthContext, invitationId: string) {
  requireAdmin(ctx);
  requireFeature(ctx, "teams");
  const inv = getOrgInvitation(ctx.org.id, invitationId);
  if (inv.acceptedAt) throw new ApiError(400, "Invitația a fost deja acceptată");
  if (inv.revokedAt) throw new ApiError(400, "Invitația a fost revocată");
  if (inv.expiresAt.getTime() < Date.now()) {
    // invitația expirată nu mai ocupa un loc: verificăm din nou
    assertSeatAvailable(ctx.org);
  }
  const token = randomToken(24);
  const now = new Date();
  getDb()
    .update(schema.invitations)
    .set({ token: hashToken(token), expiresAt: new Date(now.getTime() + INVITE_TTL_MS) })
    .where(eq(schema.invitations.id, inv.id))
    .run();
  await sendInviteEmail(ctx.org, ctx.user.name, inv.email, inv.role, token);
  return { invitation: serializeInvitation(getOrgInvitation(ctx.org.id, inv.id), ctx.user.name), token };
}

function findInvitationByToken(token: string) {
  if (!token || token.length > 200) return null;
  return (
    getDb()
      .select()
      .from(schema.invitations)
      .where(eq(schema.invitations.token, hashToken(token)))
      .get() ?? null
  );
}

function assertUsable(inv: typeof schema.invitations.$inferSelect | null) {
  if (!inv) throw new ApiError(404, "Invitația nu există sau linkul este greșit");
  if (inv.revokedAt) throw new ApiError(410, "Invitația a fost revocată");
  if (inv.acceptedAt) throw new ApiError(410, "Invitația a fost deja folosită");
  if (inv.expiresAt.getTime() < Date.now()) {
    throw new ApiError(410, "Invitația a expirat. Cere o invitație nouă.");
  }
  return inv;
}

/** Detalii publice pentru pagina /invite/<token>. */
export function getInvitationInfo(token: string) {
  const inv = assertUsable(findInvitationByToken(token));
  const db = getDb();
  const org = getOrg(inv.orgId);
  const inviter = db.select().from(schema.users).where(eq(schema.users.id, inv.invitedBy)).get();
  const hasAccount = Boolean(db.select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.email, inv.email)).get());
  return {
    orgName: org.name,
    email: inv.email,
    role: inv.role as Role,
    inviterName: inviter?.name ?? null,
    hasAccount,
    expiresAt: inv.expiresAt.toISOString(),
  };
}

/**
 * Acceptă invitația pentru utilizatorul dat. Adresa de email a contului trebuie
 * să fie cea invitată. Întoarce orgId-ul în care a intrat.
 */
export function acceptInvitation(token: string, userId: string) {
  const inv = assertUsable(findInvitationByToken(token));
  const db = getDb();
  const user = db.select().from(schema.users).where(eq(schema.users.id, userId)).get();
  if (!user) throw new ApiError(404, "Utilizator inexistent");
  if (user.email.toLowerCase() !== inv.email.toLowerCase()) {
    throw new ApiError(
      403,
      `Invitația a fost trimisă către ${inv.email}. Autentifică-te cu acea adresă pentru a o accepta.`,
      "email_mismatch",
    );
  }
  const now = new Date();
  if (!getMembership(inv.orgId, userId)) {
    // invitația ocupa deja un loc: verificăm doar membrii efectivi
    assertSeatAvailable(getOrg(inv.orgId), { includePending: false });
    db.transaction((tx) => {
      tx.insert(schema.memberships)
        .values({ id: id("mem"), orgId: inv.orgId, userId, role: inv.role, createdAt: now })
        .run();
      tx.update(schema.invitations).set({ acceptedAt: now }).where(eq(schema.invitations.id, inv.id)).run();
    });
  } else {
    db.update(schema.invitations).set({ acceptedAt: now }).where(eq(schema.invitations.id, inv.id)).run();
  }
  // a primit linkul pe email: adresa este confirmată
  if (!user.emailVerifiedAt) {
    db.update(schema.users).set({ emailVerifiedAt: now }).where(eq(schema.users.id, userId)).run();
  }
  return inv.orgId;
}

/** Folosit la înregistrare: validează tokenul fără să-l consume. */
export function peekInvitation(token: string) {
  return assertUsable(findInvitationByToken(token));
}
