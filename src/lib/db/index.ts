import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import fs from "fs";
import path from "path";
import * as schema from "./schema";
import { hashApiKey, sha256 } from "../crypto";
import { apiKeyPlain, id } from "../ids";
import bcrypt from "bcryptjs";

const DATA_DIR = path.join(process.cwd(), "data");
const DB_PATH = path.join(DATA_DIR, "votum.db");

function ensureDirs() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(path.join(DATA_DIR, "uploads"), { recursive: true });
  fs.mkdirSync(path.join(DATA_DIR, "sealed"), { recursive: true });
}

function migrate(sqlite: Database.Database) {
  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS api_keys (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id),
      name TEXT NOT NULL,
      key_hash TEXT NOT NULL,
      key_prefix TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      last_used_at INTEGER
    );
    CREATE TABLE IF NOT EXISTS envelopes (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id),
      title TEXT NOT NULL,
      status TEXT NOT NULL,
      file_name TEXT NOT NULL,
      file_path TEXT NOT NULL,
      sealed_path TEXT,
      document_hash TEXT NOT NULL,
      sealed_hash TEXT,
      message TEXT,
      created_at INTEGER NOT NULL,
      completed_at INTEGER
    );
    CREATE TABLE IF NOT EXISTS signers (
      id TEXT PRIMARY KEY,
      envelope_id TEXT NOT NULL REFERENCES envelopes(id),
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      order_index INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL,
      token TEXT NOT NULL UNIQUE,
      sign_url TEXT,
      signed_at INTEGER,
      signature_data TEXT,
      ip_address TEXT,
      user_agent TEXT,
      consent_text TEXT
    );
    CREATE TABLE IF NOT EXISTS fields (
      id TEXT PRIMARY KEY,
      envelope_id TEXT NOT NULL REFERENCES envelopes(id),
      signer_id TEXT NOT NULL REFERENCES signers(id),
      type TEXT NOT NULL,
      page INTEGER NOT NULL,
      x REAL NOT NULL,
      y REAL NOT NULL,
      width REAL NOT NULL,
      height REAL NOT NULL,
      required INTEGER NOT NULL DEFAULT 1,
      value TEXT
    );
    CREATE TABLE IF NOT EXISTS audit_events (
      id TEXT PRIMARY KEY,
      envelope_id TEXT NOT NULL REFERENCES envelopes(id),
      signer_id TEXT,
      event TEXT NOT NULL,
      detail TEXT,
      ip_address TEXT,
      user_agent TEXT,
      hash TEXT NOT NULL,
      prev_hash TEXT,
      created_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id),
      expires_at INTEGER NOT NULL,
      created_at INTEGER NOT NULL
    );
  `);
}

function seed(sqlite: Database.Database) {
  const existing = sqlite.prepare("SELECT id FROM users WHERE email = ?").get(
    "demo@votum.app",
  );
  if (existing) return;

  const userId = id("usr");
  const now = Date.now();
  const passwordHash = bcrypt.hashSync("demo1234", 10);
  sqlite
    .prepare(
      `INSERT INTO users (id, email, name, password_hash, created_at)
       VALUES (?, ?, ?, ?, ?)`,
    )
    .run(userId, "demo@votum.app", "Demo Votum", passwordHash, now);

  const plain = "votum_live_demo_key_for_agents_000000000001";
  sqlite
    .prepare(
      `INSERT INTO api_keys (id, user_id, name, key_hash, key_prefix, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
    )
    .run(
      id("key"),
      userId,
      "Demo agent key",
      hashApiKey(plain),
      plain.slice(0, 16),
      now,
    );

  // Write demo credentials for agents
  fs.writeFileSync(
    path.join(DATA_DIR, "DEMO.md"),
    `# Votum demo credentials

Email: demo@votum.app
Password: demo1234
API key: ${plain}

Base URL: http://localhost:3000
OpenAPI: http://localhost:3000/api/v1/openapi.json
Agent card: http://localhost:3000/.well-known/agent.json
`,
  );
}

const globalForDb = globalThis as unknown as {
  __votumDb?: ReturnType<typeof drizzle<typeof schema>>;
  __votumSqlite?: Database.Database;
};

function createDb() {
  ensureDirs();
  const sqlite = new Database(DB_PATH);
  sqlite.pragma("journal_mode = WAL");
  sqlite.pragma("foreign_keys = ON");
  migrate(sqlite);
  seed(sqlite);
  return { sqlite, db: drizzle(sqlite, { schema }) };
}

export function getDb() {
  if (!globalForDb.__votumDb) {
    const { sqlite, db } = createDb();
    globalForDb.__votumSqlite = sqlite;
    globalForDb.__votumDb = db;
  }
  return globalForDb.__votumDb!;
}

export function getSqlite() {
  getDb();
  return globalForDb.__votumSqlite!;
}

export { schema };
