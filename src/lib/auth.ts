import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { and, eq, gt, isNull, ne } from "drizzle-orm";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { getDb, schema } from "./db";
import { id } from "./ids";
import { hashApiKey, hashToken, randomToken } from "./crypto";
import { getPlan, TRIAL_DAYS, type Plan } from "./plans";
import { appUrl } from "./paths";
import { renderEmail, sendMessage } from "./notify";

// Mesajele implicite de validare zod în română (configurare globală, idempotentă).
z.config(z.locales.ro());

export const SESSION_COOKIE = "deacord_session";
const SESSION_DAYS = 14;

export type Role = "owner" | "admin" | "member";
export type Organization = typeof schema.organizations.$inferSelect;

export type AuthContext = {
  user: { id: string; email: string; name: string };
  org: Organization;
  role: Role;
  /** Planul efectiv (ține cont de trial expirat → personal). */
  plan: Plan;
  via: "session" | "apikey";
  /** true pentru chei API de test: plicurile create sunt testMode. */
  testMode: boolean;
  sessionId?: string;
};

/** Planul efectiv al unei organizații: trial expirat sau abonament anulat → Personal. */
export function effectivePlan(org: Organization): Plan {
  if (org.planStatus === "trialing" && org.trialEndsAt && org.trialEndsAt.getTime() < Date.now()) {
    return getPlan("personal");
  }
  if (org.planStatus === "canceled") return getPlan("personal");
  return getPlan(org.plan);
}

export async function clientMeta(req?: Request) {
  const h = req ? req.headers : await headers();
  return {
    ip: h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "127.0.0.1",
    ua: h.get("user-agent") || "",
  };
}

/* ------------------------------------------------------------------ sesiuni */

/** Inserează o sesiune în DB (fără cookie) — folosit de createSession și de teste. */
export function insertSession(
  userId: string,
  opts: { orgId?: string | null; twoFactorPending?: boolean; ip?: string; ua?: string } = {},
) {
  const db = getDb();
  const sessionId = id("ses");
  const now = new Date();
  const expiresAt = new Date(now.getTime() + SESSION_DAYS * 86400000);
  const orgId =
    opts.orgId ??
    db
      .select({ orgId: schema.memberships.orgId })
      .from(schema.memberships)
      .where(eq(schema.memberships.userId, userId))
      .get()?.orgId ??
    null;
  db.insert(schema.sessions)
    .values({
      id: sessionId,
      userId,
      orgId,
      twoFactorPending: opts.twoFactorPending ?? false,
      ipAddress: opts.ip ?? null,
      userAgent: opts.ua ? opts.ua.slice(0, 400) : null,
      createdAt: now,
      expiresAt,
    })
    .run();
  return { sessionId, expiresAt };
}

export async function createSession(
  userId: string,
  opts: { orgId?: string | null; twoFactorPending?: boolean } = {},
) {
  const meta = await clientMeta();
  const { sessionId, expiresAt } = insertSession(userId, { ...opts, ip: meta.ip, ua: meta.ua });
  const jar = await cookies();
  jar.set(SESSION_COOKIE, sessionId, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: expiresAt,
  });
  return sessionId;
}

export async function destroySession() {
  const jar = await cookies();
  const sessionId = jar.get(SESSION_COOKIE)?.value;
  if (sessionId) {
    getDb().delete(schema.sessions).where(eq(schema.sessions.id, sessionId)).run();
    jar.delete(SESSION_COOKIE);
  }
}

/** Sesiunea brută din cookie (inclusiv cele cu 2FA în așteptare). */
export async function getSessionRow() {
  const jar = await cookies();
  const sessionId = jar.get(SESSION_COOKIE)?.value;
  if (!sessionId) return null;
  const session = getDb()
    .select()
    .from(schema.sessions)
    .where(eq(schema.sessions.id, sessionId))
    .get();
  if (!session || session.expiresAt.getTime() < Date.now()) return null;
  return session;
}

/** Marchează sesiunea ca autentificată complet (după codul 2FA). */
export function completeTwoFactorSession(sessionId: string) {
  getDb()
    .update(schema.sessions)
    .set({ twoFactorPending: false })
    .where(eq(schema.sessions.id, sessionId))
    .run();
}

export function deleteSessionById(sessionId: string) {
  getDb().delete(schema.sessions).where(eq(schema.sessions.id, sessionId)).run();
}

export function listSessions(userId: string, currentSessionId?: string) {
  return getDb()
    .select()
    .from(schema.sessions)
    .where(and(eq(schema.sessions.userId, userId), gt(schema.sessions.expiresAt, new Date())))
    .all()
    .filter((s) => !s.twoFactorPending)
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
    .map((s) => ({
      id: s.id,
      ipAddress: s.ipAddress,
      userAgent: s.userAgent,
      createdAt: s.createdAt.toISOString(),
      expiresAt: s.expiresAt.toISOString(),
      current: s.id === currentSessionId,
    }));
}

/** Revocă o sesiune a utilizatorului; întoarce false dacă nu există. */
export function revokeSession(userId: string, sessionId: string) {
  const res = getDb()
    .delete(schema.sessions)
    .where(and(eq(schema.sessions.id, sessionId), eq(schema.sessions.userId, userId)))
    .run();
  return res.changes > 0;
}

/** Revocă toate sesiunile utilizatorului, opțional păstrând una (cea curentă). */
export function revokeAllSessions(userId: string, keepSessionId?: string) {
  const res = getDb()
    .delete(schema.sessions)
    .where(
      keepSessionId
        ? and(eq(schema.sessions.userId, userId), ne(schema.sessions.id, keepSessionId))
        : eq(schema.sessions.userId, userId),
    )
    .run();
  return res.changes;
}

/** Schimbă organizația activă a sesiunii (doar dacă utilizatorul e membru). */
export function setSessionOrg(sessionId: string, userId: string, orgId: string) {
  const db = getDb();
  const m = db
    .select()
    .from(schema.memberships)
    .where(and(eq(schema.memberships.userId, userId), eq(schema.memberships.orgId, orgId)))
    .get();
  if (!m) return false;
  db.update(schema.sessions).set({ orgId }).where(eq(schema.sessions.id, sessionId)).run();
  return true;
}

/* --------------------------------------------------------------- contexte */

/** Construiește contextul pentru un utilizator + organizație (fără cookie). */
export function contextFor(
  userId: string,
  orgId: string | null,
  extra: Pick<AuthContext, "via" | "testMode" | "sessionId">,
): AuthContext | null {
  const db = getDb();
  const user = db.select().from(schema.users).where(eq(schema.users.id, userId)).get();
  if (!user) return null;
  const memberships = db
    .select()
    .from(schema.memberships)
    .where(eq(schema.memberships.userId, userId))
    .all();
  const membership = memberships.find((m) => m.orgId === orgId) ?? memberships[0];
  if (!membership) return null;
  const org = db
    .select()
    .from(schema.organizations)
    .where(eq(schema.organizations.id, membership.orgId))
    .get();
  if (!org) return null;
  return {
    user: { id: user.id, email: user.email, name: user.name },
    org,
    role: membership.role as Role,
    plan: effectivePlan(org),
    ...extra,
  };
}

function apiKeyRecord(authHeader: string | null) {
  if (!authHeader) return null;
  const key = authHeader.replace(/^Bearer\s+/i, "").trim();
  if (!key.startsWith("deacord_")) return null;
  return (
    getDb()
      .select()
      .from(schema.apiKeys)
      .where(and(eq(schema.apiKeys.keyHash, hashApiKey(key)), isNull(schema.apiKeys.revokedAt)))
      .get() ?? null
  );
}

/**
 * Contextul pentru o cheie API. Cheia e acceptată doar dacă organizația are
 * funcția `api` în planul efectiv și utilizatorul care a creat-o e încă membru.
 */
export function contextFromApiKeyHeader(authHeader: string | null): AuthContext | null {
  const record = apiKeyRecord(authHeader);
  if (!record) return null;
  const ctx = contextFor(record.userId, record.orgId, {
    via: "apikey",
    testMode: record.mode === "test",
  });
  // contextFor cade pe altă organizație dacă membership-ul a dispărut — refuzăm.
  if (!ctx || ctx.org.id !== record.orgId || !ctx.plan.features.api) return null;
  getDb()
    .update(schema.apiKeys)
    .set({ lastUsedAt: new Date() })
    .where(eq(schema.apiKeys.id, record.id))
    .run();
  return ctx;
}

/**
 * Contextul de autentificare pentru rute API și componente server.
 * Ordine: cheie API (Authorization: Bearer deacord_…), apoi cookie de sesiune.
 * Sesiunile cu 2FA în așteptare NU sunt autentificate.
 */
export async function getAuthContext(req?: Request): Promise<AuthContext | null> {
  const authHeader = req ? req.headers.get("authorization") : null;
  if (authHeader) {
    const viaKey = contextFromApiKeyHeader(authHeader);
    if (viaKey) return viaKey;
    if (/^Bearer\s+deacord_/i.test(authHeader)) return null;
  }
  const session = await getSessionRow();
  if (!session || session.twoFactorPending) return null;
  return contextFor(session.userId, session.orgId, {
    via: "session",
    testMode: false,
    sessionId: session.id,
  });
}

/** Pentru pagini server din /app: redirecționează la /login dacă nu există sesiune. */
export async function requireAuthContext(): Promise<AuthContext> {
  const ctx = await getAuthContext();
  if (!ctx) redirect("/login");
  return ctx;
}

export function canManageOrg(ctx: AuthContext) {
  return ctx.role === "owner" || ctx.role === "admin";
}

/* -------------------------------------------------------------- utilizatori */

export const PASSWORD_MIN = 8;
export const passwordSchema = z
  .string()
  .min(PASSWORD_MIN, `Parola trebuie să aibă cel puțin ${PASSWORD_MIN} caractere`)
  .max(200, "Parola este prea lungă");
export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email("Adresa de email nu este validă").max(254));

export function hashPassword(password: string) {
  return bcrypt.hashSync(password, 10);
}

/** Creează utilizatorul + organizația lui (trial Pro 14 zile). Nu creează sesiune. */
export function createUserWithOrg(params: {
  email: string;
  name: string;
  password: string;
  orgName?: string;
}) {
  const db = getDb();
  const email = params.email.trim().toLowerCase();
  if (db.select().from(schema.users).where(eq(schema.users.email, email)).get()) {
    throw new Error("Există deja un cont cu acest email");
  }
  const now = new Date();
  const userId = id("usr");
  const orgId = id("org");
  db.transaction((tx) => {
    tx.insert(schema.users)
      .values({
        id: userId,
        email,
        name: params.name.trim(),
        passwordHash: hashPassword(params.password),
        createdAt: now,
      })
      .run();
    tx.insert(schema.organizations)
      .values({
        id: orgId,
        name: params.orgName?.trim() || `${params.name.trim()} — spațiu de lucru`,
        plan: "pro",
        planStatus: "trialing",
        trialEndsAt: new Date(now.getTime() + TRIAL_DAYS * 86400000),
        createdAt: now,
      })
      .run();
    tx.insert(schema.memberships)
      .values({ id: id("mem"), orgId, userId, role: "owner", createdAt: now })
      .run();
  });
  return { userId, orgId };
}

/** Creează doar utilizatorul (fără organizație) — pentru cei care vin dintr-o invitație. */
export function createUserOnly(params: {
  email: string;
  name: string;
  password: string;
  emailVerified?: boolean;
}) {
  const db = getDb();
  const email = params.email.trim().toLowerCase();
  if (db.select().from(schema.users).where(eq(schema.users.email, email)).get()) {
    throw new Error("Există deja un cont cu acest email");
  }
  const now = new Date();
  const userId = id("usr");
  db.insert(schema.users)
    .values({
      id: userId,
      email,
      name: params.name.trim(),
      passwordHash: hashPassword(params.password),
      emailVerifiedAt: params.emailVerified ? now : null,
      createdAt: now,
    })
    .run();
  return { userId };
}

/**
 * Garantează că utilizatorul are cel puțin o organizație (ex. după ce a fost
 * scos din singura echipă). Creează un spațiu personal pe planul Personal.
 */
export function ensureUserHasOrg(userId: string) {
  const db = getDb();
  const m = db
    .select()
    .from(schema.memberships)
    .where(eq(schema.memberships.userId, userId))
    .get();
  if (m) return m.orgId;
  const user = db.select().from(schema.users).where(eq(schema.users.id, userId)).get();
  if (!user) throw new Error("Utilizator inexistent");
  const now = new Date();
  const orgId = id("org");
  db.transaction((tx) => {
    tx.insert(schema.organizations)
      .values({
        id: orgId,
        name: `${user.name} — spațiu de lucru`,
        plan: "personal",
        planStatus: "free",
        createdAt: now,
      })
      .run();
    tx.insert(schema.memberships).values({ id: id("mem"), orgId, userId, role: "owner", createdAt: now }).run();
  });
  return orgId;
}

let dummyHash: string | null = null;

/** Verifică email + parolă. Întoarce utilizatorul sau aruncă. */
export function verifyPassword(email: string, password: string) {
  const user = getDb()
    .select()
    .from(schema.users)
    .where(eq(schema.users.email, email.trim().toLowerCase()))
    .get();
  if (!user) {
    // timp constant: nu dezvăluim existența contului prin durata răspunsului
    dummyHash ??= bcrypt.hashSync("deacord-dummy-password", 10);
    bcrypt.compareSync(password, dummyHash);
    throw new Error("Email sau parolă incorectă");
  }
  if (!bcrypt.compareSync(password, user.passwordHash)) {
    throw new Error("Email sau parolă incorectă");
  }
  return user;
}

export function getUserById(userId: string) {
  return getDb().select().from(schema.users).where(eq(schema.users.id, userId)).get() ?? null;
}

export function getUserByEmail(email: string) {
  return (
    getDb()
      .select()
      .from(schema.users)
      .where(eq(schema.users.email, email.trim().toLowerCase()))
      .get() ?? null
  );
}

export function updateProfile(userId: string, patch: { name?: string; phone?: string | null }) {
  const set: Partial<typeof schema.users.$inferInsert> = {};
  if (patch.name !== undefined) set.name = patch.name.trim();
  if (patch.phone !== undefined) set.phone = patch.phone;
  if (Object.keys(set).length) {
    getDb().update(schema.users).set(set).where(eq(schema.users.id, userId)).run();
  }
}

/** Schimbă parola (cere parola curentă) și închide celelalte sesiuni. */
export function changePassword(
  userId: string,
  currentPassword: string,
  newPassword: string,
  keepSessionId?: string,
) {
  const user = getUserById(userId);
  if (!user) throw new ApiError(404, "Utilizator inexistent");
  if (!bcrypt.compareSync(currentPassword, user.passwordHash)) {
    throw new ApiError(403, "Parola curentă este incorectă");
  }
  getDb()
    .update(schema.users)
    .set({ passwordHash: hashPassword(newPassword) })
    .where(eq(schema.users.id, userId))
    .run();
  revokeAllSessions(userId, keepSessionId);
}

/** Număr de telefon → E.164. Numerele românești fără prefix (07…) primesc +40. */
export function normalizePhone(raw: string): string | null {
  let s = raw.trim().replace(/[\s.\-()/]/g, "");
  if (s.startsWith("00")) s = `+${s.slice(2)}`;
  else if (/^0[237]\d{8}$/.test(s)) s = `+40${s.slice(1)}`;
  else if (/^40[237]\d{8}$/.test(s)) s = `+${s}`;
  return /^\+[1-9]\d{7,14}$/.test(s) ? s : null;
}

/* ---------------------------------------------- token-uri de unică folosință */

export type AuthTokenType = "password_reset" | "email_verify";
export const RESET_TOKEN_TTL_MS = 60 * 60 * 1000;
export const VERIFY_TOKEN_TTL_MS = 48 * 60 * 60 * 1000;

/** Emite un token nou (invalidând pe cele nefolosite de același tip). Întoarce tokenul în clar. */
export function issueAuthToken(userId: string, type: AuthTokenType, ttlMs: number) {
  const db = getDb();
  const now = new Date();
  db.update(schema.authTokens)
    .set({ usedAt: now })
    .where(
      and(
        eq(schema.authTokens.userId, userId),
        eq(schema.authTokens.type, type),
        isNull(schema.authTokens.usedAt),
      ),
    )
    .run();
  const token = randomToken(32);
  db.insert(schema.authTokens)
    .values({
      id: id("tok"),
      userId,
      type,
      tokenHash: hashToken(token),
      expiresAt: new Date(now.getTime() + ttlMs),
      createdAt: now,
    })
    .run();
  return token;
}

/** Consumă tokenul (o singură dată). Întoarce userId sau null dacă e invalid/expirat/folosit. */
export function consumeAuthToken(token: string, type: AuthTokenType, now = new Date()) {
  if (!token || token.length > 200) return null;
  const db = getDb();
  const row = db
    .select()
    .from(schema.authTokens)
    .where(and(eq(schema.authTokens.tokenHash, hashToken(token)), eq(schema.authTokens.type, type)))
    .get();
  if (!row || row.usedAt || row.expiresAt.getTime() < now.getTime()) return null;
  const res = db
    .update(schema.authTokens)
    .set({ usedAt: now })
    .where(and(eq(schema.authTokens.id, row.id), isNull(schema.authTokens.usedAt)))
    .run();
  return res.changes > 0 ? row.userId : null;
}

export async function sendVerificationEmail(userId: string) {
  const user = getUserById(userId);
  if (!user || user.emailVerifiedAt) return false;
  const token = issueAuthToken(userId, "email_verify", VERIFY_TOKEN_TTL_MS);
  const url = `${appUrl()}/verify-email/${token}`;
  const { html, text } = renderEmail({
    heading: "Confirmă adresa de email",
    paragraphs: [
      `Bună, ${user.name}!`,
      "Confirmă că această adresă de email îți aparține ca să poți folosi DeAcord fără restricții.",
    ],
    cta: { label: "Confirmă adresa", url },
    note: "Linkul este valabil 48 de ore. Dacă nu ți-ai creat un cont DeAcord, ignoră acest mesaj.",
  });
  await sendMessage({
    channel: "email",
    kind: "email_verify",
    to: user.email,
    subject: "Confirmă adresa de email · DeAcord",
    html,
    text,
  });
  return true;
}

export function verifyEmailToken(token: string) {
  const userId = consumeAuthToken(token, "email_verify");
  if (!userId) return null;
  getDb()
    .update(schema.users)
    .set({ emailVerifiedAt: new Date() })
    .where(eq(schema.users.id, userId))
    .run();
  return userId;
}

/** Trimite linkul de resetare dacă există contul. Nu dezvăluie nimic apelantului. */
export async function requestPasswordReset(email: string) {
  const user = getUserByEmail(email);
  if (!user) return;
  const token = issueAuthToken(user.id, "password_reset", RESET_TOKEN_TTL_MS);
  const url = `${appUrl()}/reset-password/${token}`;
  const { html, text } = renderEmail({
    heading: "Resetează parola",
    paragraphs: [
      `Bună, ${user.name}!`,
      "Am primit o cerere de resetare a parolei pentru contul tău DeAcord. Alege o parolă nouă folosind butonul de mai jos.",
    ],
    cta: { label: "Alege o parolă nouă", url },
    note: "Linkul este valabil o oră și poate fi folosit o singură dată. Dacă nu ai cerut resetarea, ignoră mesajul — parola ta rămâne neschimbată.",
  });
  await sendMessage({
    channel: "email",
    kind: "password_reset",
    to: user.email,
    subject: "Resetarea parolei · DeAcord",
    html,
    text,
  });
}

/** Setează parola nouă și închide toate sesiunile utilizatorului. */
export function resetPasswordWithToken(token: string, newPassword: string) {
  const userId = consumeAuthToken(token, "password_reset");
  if (!userId) return null;
  const db = getDb();
  db.update(schema.users)
    .set({
      passwordHash: hashPassword(newPassword),
      // cine a primit linkul pe email a dovedit că deține adresa
      emailVerifiedAt: getUserById(userId)?.emailVerifiedAt ?? new Date(),
    })
    .where(eq(schema.users.id, userId))
    .run();
  revokeAllSessions(userId);
  return userId;
}

/* --------------------------------------------------- ajutoare pentru rute API */

/** Eroare cu status HTTP; mesajul ajunge la client (în română). */
export class ApiError extends Error {
  status: number;
  code?: string;
  extra?: Record<string, unknown>;
  constructor(status: number, message: string, code?: string, extra?: Record<string, unknown>) {
    super(message);
    this.status = status;
    this.code = code;
    this.extra = extra;
  }
}

/** 402 standard pentru depășirea planului. */
export function planLimit(message: string) {
  return new ApiError(402, message, "plan_limit", { upgrade: true });
}

export function errorResponse(e: unknown): Response {
  if (e instanceof ApiError) {
    return Response.json(
      { error: e.message, ...(e.code ? { code: e.code } : {}), ...(e.extra ?? {}) },
      { status: e.status },
    );
  }
  if (e instanceof z.ZodError) {
    const issue = e.issues[0];
    const path = issue?.path?.length ? `${issue.path.join(".")}: ` : "";
    return Response.json(
      { error: `${path}${issue?.message ?? "Date invalide"}`, code: "invalid_request" },
      { status: 400 },
    );
  }
  const name = (e as { name?: string; constructor?: { name?: string } })?.constructor?.name;
  if (name === "PlanLimitError" || (e as { name?: string })?.name === "PlanLimitError") {
    return Response.json(
      { error: (e as Error).message, code: "plan_limit", upgrade: true },
      { status: 402 },
    );
  }
  const status = (e as { status?: unknown })?.status;
  if (typeof status === "number" && status >= 400 && status < 600 && e instanceof Error) {
    const code = (e as { code?: unknown }).code;
    return Response.json(
      { error: e.message, ...(typeof code === "string" ? { code } : {}) },
      { status },
    );
  }
  console.error("[api]", e);
  return Response.json({ error: "A apărut o eroare internă. Încearcă din nou." }, { status: 500 });
}

/** Înfășoară un handler de rută: transformă ApiError / ZodError / PlanLimitError în JSON. */
export function apiHandler<A extends unknown[]>(fn: (req: Request, ...args: A) => Promise<Response>) {
  return async (req: Request, ...args: A): Promise<Response> => {
    try {
      return await fn(req, ...args);
    } catch (e) {
      return errorResponse(e);
    }
  };
}

/** Citește și validează corpul JSON. */
export async function parseJson<T extends z.ZodType>(req: Request, schemaDef: T): Promise<z.infer<T>> {
  let body: unknown;
  try {
    const text = await req.text();
    body = text ? JSON.parse(text) : {};
  } catch {
    throw new ApiError(400, "Corpul cererii nu este JSON valid", "invalid_json");
  }
  return schemaDef.parse(body);
}

/** Context obligatoriu (sesiune sau cheie API). */
export async function requireAuth(req: Request): Promise<AuthContext> {
  const ctx = await getAuthContext(req);
  if (ctx) return ctx;
  const header = req.headers.get("authorization");
  const record = apiKeyRecord(header);
  if (record) {
    const owner = contextFor(record.userId, record.orgId, { via: "apikey", testMode: false });
    if (owner && owner.org.id === record.orgId && !owner.plan.features.api) {
      throw planLimit("Accesul prin API este disponibil în planul Pro.");
    }
  }
  throw new ApiError(401, "Autentificare necesară", "unauthorized");
}

/** Doar sesiune din browser (nu cheie API). */
export async function requireSessionAuth(req: Request): Promise<AuthContext> {
  const ctx = await requireAuth(req);
  if (ctx.via !== "session") {
    throw new ApiError(403, "Această operație nu este disponibilă prin cheie API", "session_required");
  }
  return ctx;
}

export function requireAdmin(ctx: AuthContext) {
  if (!canManageOrg(ctx)) {
    throw new ApiError(403, "Doar proprietarul sau un administrator poate face această operație", "forbidden");
  }
}

export function requireOwner(ctx: AuthContext) {
  if (ctx.role !== "owner") {
    throw new ApiError(403, "Doar proprietarul organizației poate face această operație", "forbidden");
  }
}

const FEATURE_MESSAGES: Partial<Record<keyof Plan["features"], string>> = {
  teams: "Echipele sunt disponibile în planul Pro.",
  api: "Accesul prin API este disponibil în planul Pro.",
  webhooks: "Webhook-urile sunt disponibile în planul Pro.",
  bulkSend: "Trimiterea în masă este disponibilă în planul Pro.",
};

export function requireFeature(ctx: AuthContext, feature: keyof Plan["features"]) {
  if (!ctx.plan.features[feature]) {
    throw planLimit(FEATURE_MESSAGES[feature] ?? "Funcția nu este inclusă în planul tău.");
  }
}
