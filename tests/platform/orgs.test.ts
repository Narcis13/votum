import { describe, expect, it } from "vitest";
import { setupDataDir, makeUser, ctxFor, uniqueEmail } from "./helpers";

setupDataDir("orgs");
const orgs = await import("@/lib/orgs");
const auth = await import("@/lib/auth");
const { getDb, schema } = await import("@/lib/db");

function inviteToken(email: string) {
  const msg = getDb()
    .select()
    .from(schema.messages)
    .all()
    .filter((m) => m.kind === "team_invite" && m.recipient === email)
    .at(-1)!;
  return msg.body.match(/invite\/([A-Za-z0-9_-]+)/)![1];
}

async function expectApiError(p: unknown, status: number, re?: RegExp) {
  try {
    await (typeof p === "function" ? (p as () => unknown)() : p);
  } catch (e) {
    expect(e).toBeInstanceOf(auth.ApiError);
    expect((e as InstanceType<typeof auth.ApiError>).status).toBe(status);
    if (re) expect((e as Error).message).toMatch(re);
    return e as InstanceType<typeof auth.ApiError>;
  }
  throw new Error(`se aștepta ApiError ${status}`);
}

describe("invitații și locuri", () => {
  it("planul Personal nu are echipe (402)", async () => {
    const { ctx } = await makeUser({ plan: "personal", planStatus: "free" });
    const e = await expectApiError(() => orgs.inviteMember(ctx, { email: uniqueEmail(), role: "member" }), 402);
    expect(e.code).toBe("plan_limit");
    expect(e.extra).toEqual({ upgrade: true });
  });

  it("în trial: maximum 5 (membri + invitații în așteptare)", async () => {
    const { ctx } = await makeUser();
    for (let i = 0; i < 4; i++) await orgs.inviteMember(ctx, { email: uniqueEmail("inv"), role: "member" });
    await expectApiError(() => orgs.inviteMember(ctx, { email: uniqueEmail("inv"), role: "member" }), 402, /5 membri/);
  });

  it("pe plan plătit: limita = org.seats; invitația revocată eliberează locul", async () => {
    const { ctx } = await makeUser({ plan: "pro", planStatus: "active", seats: 2 });
    const { invitation } = await orgs.inviteMember(ctx, { email: uniqueEmail("s"), role: "member" });
    await expectApiError(() => orgs.inviteMember(ctx, { email: uniqueEmail("s"), role: "member" }), 402, /2 locuri/);
    orgs.revokeInvitation(ctx, invitation.id);
    await orgs.inviteMember(ctx, { email: uniqueEmail("s"), role: "member" });
  });

  it("invitație duplicată → 409; membru existent → 409", async () => {
    const owner = await makeUser();
    const email = uniqueEmail("dup");
    await orgs.inviteMember(owner.ctx, { email, role: "member" });
    await expectApiError(() => orgs.inviteMember(owner.ctx, { email: email.toUpperCase(), role: "member" }), 409);
    await expectApiError(() => orgs.inviteMember(owner.ctx, { email: owner.email, role: "member" }), 409);
  });

  it("acceptare: tokenul e stocat hash-uit, cere același email, se folosește o dată", async () => {
    const owner = await makeUser({ name: "Proprietar" });
    const invitee = await makeUser({ name: "Invitat" });
    const stranger = await makeUser();
    await orgs.inviteMember(owner.ctx, { email: invitee.email, role: "admin" });
    const token = inviteToken(invitee.email);
    expect(getDb().select().from(schema.invitations).all().some((i) => i.token === token)).toBe(false);

    const info = orgs.getInvitationInfo(token);
    expect(info).toMatchObject({ email: invitee.email, role: "admin", inviterName: "Proprietar", hasAccount: true });

    await expectApiError(() => orgs.acceptInvitation(token, stranger.userId), 403, /Invitația a fost trimisă către/);
    expect(orgs.acceptInvitation(token, invitee.userId)).toBe(owner.orgId);
    await expectApiError(() => orgs.acceptInvitation(token, invitee.userId), 410);
    expect(orgs.listUserOrgs(invitee.userId).map((o) => o.id).sort()).toEqual([invitee.orgId, owner.orgId].sort());
    expect(orgs.listMembers(owner.orgId).find((m) => m.userId === invitee.userId)?.role).toBe("admin");
  });

  it("invitație expirată / revocată / retrimisă", async () => {
    const owner = await makeUser();
    const email = uniqueEmail("exp");
    const { invitation } = await orgs.inviteMember(owner.ctx, { email, role: "member" });
    const oldToken = inviteToken(email);
    const { eq } = await import("drizzle-orm");
    getDb().update(schema.invitations).set({ expiresAt: new Date(Date.now() - 1000) }).where(eq(schema.invitations.id, invitation.id)).run();
    await expectApiError(() => orgs.getInvitationInfo(oldToken), 410, /expirat/);
    await orgs.resendInvitation(owner.ctx, invitation.id);
    const newToken = inviteToken(email);
    expect(newToken).not.toBe(oldToken);
    await expectApiError(() => orgs.getInvitationInfo(oldToken), 404);
    expect(orgs.getInvitationInfo(newToken).email).toBe(email);
    orgs.revokeInvitation(owner.ctx, invitation.id);
    await expectApiError(() => orgs.getInvitationInfo(newToken), 410, /revocată/);
  });
});

describe("roluri și proprietar", () => {
  async function team() {
    const owner = await makeUser({ name: "Owner" });
    const admin = await makeUser({ name: "Admin" });
    const member = await makeUser({ name: "Member" });
    for (const [u, role] of [[admin, "admin"], [member, "member"]] as const) {
      await orgs.inviteMember(owner.ctx, { email: u.email, role });
      orgs.acceptInvitation(inviteToken(u.email), u.userId);
    }
    return {
      owner,
      admin: { ...admin, ctx: await ctxFor(admin.userId, owner.orgId) },
      member: { ...member, ctx: await ctxFor(member.userId, owner.orgId) },
    };
  }

  it("membrii obișnuiți nu pot administra", async () => {
    const t = await team();
    await expectApiError(() => orgs.inviteMember(t.member.ctx, { email: uniqueEmail(), role: "member" }), 403);
    await expectApiError(() => orgs.removeMember(t.member.ctx, t.admin.userId), 403);
    await expectApiError(() => orgs.updateOrgSettings(t.member.ctx, { name: "X" }), 403);
  });

  it("proprietarul nu poate fi eliminat, retrogradat sau pleca fără transfer", async () => {
    const t = await team();
    await expectApiError(() => orgs.removeMember(t.admin.ctx, t.owner.userId), 400);
    await expectApiError(() => orgs.changeMemberRole(t.admin.ctx, t.owner.userId, "member"), 400);
    await expectApiError(() => orgs.leaveOrg(t.owner.ctx), 400, /Transferă/);
    await expectApiError(() => orgs.transferOwnership(t.admin.ctx, t.admin.userId), 403);
  });

  it("doar proprietarul elimină un administrator; adminul elimină membri", async () => {
    const t = await team();
    const admin2 = await makeUser();
    await orgs.inviteMember(t.owner.ctx, { email: admin2.email, role: "admin" });
    orgs.acceptInvitation(inviteToken(admin2.email), admin2.userId);
    await expectApiError(() => orgs.removeMember(t.admin.ctx, admin2.userId), 403);
    orgs.removeMember(t.admin.ctx, t.member.userId);
    expect(orgs.listMembers(t.owner.orgId).some((m) => m.userId === t.member.userId)).toBe(false);
    orgs.removeMember(t.owner.ctx, admin2.userId);
  });

  it("transferul de proprietate: noul proprietar, fostul devine admin, mereu un singur owner", async () => {
    const t = await team();
    orgs.transferOwnership(t.owner.ctx, t.member.userId);
    const roles = Object.fromEntries(orgs.listMembers(t.owner.orgId).map((m) => [m.userId, m.role]));
    expect(roles[t.member.userId]).toBe("owner");
    expect(roles[t.owner.userId]).toBe("admin");
    expect(Object.values(roles).filter((r) => r === "owner")).toHaveLength(1);
    // fostul proprietar poate pleca acum
    const ownerCtx = await ctxFor(t.owner.userId, t.owner.orgId);
    const fallback = orgs.leaveOrg(ownerCtx);
    expect(fallback).not.toBe(t.owner.orgId);
  });

  it("eliminarea revocă cheile API ale membrului în acea organizație și îi lasă un spațiu propriu", async () => {
    const owner = await makeUser();
    const invited = auth.createUserOnly({ email: uniqueEmail("solo"), name: "Solo", password: "parola-sigura-1" });
    const email = auth.getUserById(invited.userId)!.email;
    await orgs.inviteMember(owner.ctx, { email, role: "admin" });
    orgs.acceptInvitation(inviteToken(email), invited.userId);
    const { createApiKey } = await import("@/lib/apikeys");
    const key = createApiKey(await ctxFor(invited.userId, owner.orgId), { name: "k", mode: "live" });
    orgs.removeMember(owner.ctx, invited.userId);
    const req = new Request("http://x", { headers: { authorization: `Bearer ${key.key}` } });
    expect(auth.contextFromApiKeyHeader(req.headers.get("authorization"))).toBeNull();
    expect(orgs.listUserOrgs(invited.userId)).toHaveLength(1);
  });

  it("setări organizație", async () => {
    const t = await team();
    const org = orgs.updateOrgSettings(t.admin.ctx, { name: "Firma SRL", cui: "RO123456", address: "Str. X 1", defaultReminderDays: 5 });
    expect(orgs.serializeOrg(org)).toMatchObject({ name: "Firma SRL", cui: "RO123456", defaultReminderDays: 5 });
  });
});
