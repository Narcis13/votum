import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import bcrypt from "bcryptjs";
import path from "path";
import * as schema from "./schema";
import { hashApiKey } from "../crypto";
import { id } from "../ids";
import { DB_PATH, ensureDataDirs } from "../paths";

export const DEMO_EMAIL = "demo@deacord.eu";
export const DEMO_PASSWORD = "demo1234";
export const DEMO_API_KEY = "deacord_test_demo_key_for_agents_0000000000000001";

/** Cont demo: implicit doar în afara producției; în producție doar cu DEACORD_SEED_DEMO=1. */
function seedDemo(sqlite: Database.Database) {
  const wanted =
    process.env.DEACORD_SEED_DEMO === "1" ||
    (process.env.NODE_ENV !== "production" && process.env.DEACORD_SEED_DEMO !== "0");
  if (!wanted) return;
  if (sqlite.prepare("SELECT id FROM users WHERE email = ?").get(DEMO_EMAIL)) return;

  const now = Date.now();
  const userId = id("usr");
  const orgId = id("org");
  const tx = sqlite.transaction(() => {
    sqlite
      .prepare(
        `INSERT INTO users (id, email, name, password_hash, email_verified_at, totp_enabled, created_at)
         VALUES (?, ?, ?, ?, ?, 0, ?)`,
      )
      .run(userId, DEMO_EMAIL, "Ana Demo", bcrypt.hashSync(DEMO_PASSWORD, 10), now, now);
    sqlite
      .prepare(
        `INSERT INTO organizations (id, name, plan, plan_status, billing_cycle, seats, default_reminder_days, created_at)
         VALUES (?, ?, 'pro', 'active', 'yearly', 5, 3, ?)`,
      )
      .run(orgId, "Demo SRL", now);
    sqlite
      .prepare(`INSERT INTO memberships (id, org_id, user_id, role, created_at) VALUES (?, ?, ?, 'owner', ?)`)
      .run(id("mem"), orgId, userId, now);
    sqlite
      .prepare(
        `INSERT INTO api_keys (id, org_id, user_id, name, mode, key_hash, key_prefix, created_at)
         VALUES (?, ?, ?, ?, 'test', ?, ?, ?)`,
      )
      .run(id("key"), orgId, userId, "Cheie demo (test)", hashApiKey(DEMO_API_KEY), DEMO_API_KEY.slice(0, 18), now);
  });
  tx();
}

const globalForDb = globalThis as unknown as {
  __deacordDb?: ReturnType<typeof drizzle<typeof schema>>;
  __deacordSqlite?: Database.Database;
};

function createDb() {
  ensureDataDirs();
  const sqlite = new Database(DB_PATH);
  sqlite.pragma("journal_mode = WAL");
  sqlite.pragma("foreign_keys = ON");
  sqlite.pragma("busy_timeout = 5000");
  const db = drizzle(sqlite, { schema });
  migrate(db, {
    migrationsFolder: process.env.DEACORD_MIGRATIONS_DIR || path.join(process.cwd(), "drizzle"),
  });
  seedDemo(sqlite);
  return { sqlite, db };
}

export function getDb() {
  if (!globalForDb.__deacordDb) {
    const { sqlite, db } = createDb();
    globalForDb.__deacordSqlite = sqlite;
    globalForDb.__deacordDb = db;
  }
  return globalForDb.__deacordDb!;
}

export function getSqlite() {
  getDb();
  return globalForDb.__deacordSqlite!;
}

export { schema };
