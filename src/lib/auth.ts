import { cookies } from "next/headers";
import { eq } from "drizzle-orm";
import bcrypt from "bcryptjs";
import { getDb, schema } from "./db";
import { id } from "./ids";
import { hashApiKey } from "./crypto";

const SESSION_COOKIE = "votum_session";
const SESSION_DAYS = 14;

export async function createSession(userId: string) {
  const db = getDb();
  const sessionId = id("ses");
  const now = new Date();
  const expiresAt = new Date(now.getTime() + SESSION_DAYS * 86400000);
  db.insert(schema.sessions)
    .values({
      id: sessionId,
      userId,
      createdAt: now,
      expiresAt,
    })
    .run();
  const jar = await cookies();
  jar.set(SESSION_COOKIE, sessionId, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
  return sessionId;
}

export async function destroySession() {
  const jar = await cookies();
  const sessionId = jar.get(SESSION_COOKIE)?.value;
  if (sessionId) {
    const db = getDb();
    db.delete(schema.sessions).where(eq(schema.sessions.id, sessionId)).run();
    jar.delete(SESSION_COOKIE);
  }
}

export async function getCurrentUser() {
  const jar = await cookies();
  const sessionId = jar.get(SESSION_COOKIE)?.value;
  if (!sessionId) return null;
  const db = getDb();
  const session = db
    .select()
    .from(schema.sessions)
    .where(eq(schema.sessions.id, sessionId))
    .get();
  if (!session || session.expiresAt.getTime() < Date.now()) {
    return null;
  }
  const user = db
    .select()
    .from(schema.users)
    .where(eq(schema.users.id, session.userId))
    .get();
  if (!user) return null;
  return { id: user.id, email: user.email, name: user.name };
}

export async function registerUser(
  email: string,
  name: string,
  password: string,
) {
  const db = getDb();
  const existing = db
    .select()
    .from(schema.users)
    .where(eq(schema.users.email, email.toLowerCase()))
    .get();
  if (existing) throw new Error("Email deja folosit");
  const userId = id("usr");
  db.insert(schema.users)
    .values({
      id: userId,
      email: email.toLowerCase(),
      name,
      passwordHash: bcrypt.hashSync(password, 10),
      createdAt: new Date(),
    })
    .run();
  await createSession(userId);
  return userId;
}

export async function loginUser(email: string, password: string) {
  const db = getDb();
  const user = db
    .select()
    .from(schema.users)
    .where(eq(schema.users.email, email.toLowerCase()))
    .get();
  if (!user || !bcrypt.compareSync(password, user.passwordHash)) {
    throw new Error("Email sau parolă incorrectă");
  }
  await createSession(user.id);
  return user.id;
}

export async function authenticateApiKey(authHeader: string | null) {
  if (!authHeader) return null;
  const key = authHeader.replace(/^Bearer\s+/i, "").trim();
  if (!key.startsWith("votum_")) return null;
  const db = getDb();
  const keyHash = hashApiKey(key);
  const record = db
    .select()
    .from(schema.apiKeys)
    .where(eq(schema.apiKeys.keyHash, keyHash))
    .get();
  if (!record) return null;
  db.update(schema.apiKeys)
    .set({ lastUsedAt: new Date() })
    .where(eq(schema.apiKeys.id, record.id))
    .run();
  const user = db
    .select()
    .from(schema.users)
    .where(eq(schema.users.id, record.userId))
    .get();
  return user ? { id: user.id, email: user.email, name: user.name } : null;
}

export async function requireUser() {
  const user = await getCurrentUser();
  if (!user) throw new Error("UNAUTHORIZED");
  return user;
}
