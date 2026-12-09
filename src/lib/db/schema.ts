import { sqliteTable, text, integer, real } from "drizzle-orm/sqlite-core";

export const users = sqliteTable("users", {
  id: text("id").primaryKey(),
  email: text("email").notNull().unique(),
  name: text("name").notNull(),
  passwordHash: text("password_hash").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
});

export const apiKeys = sqliteTable("api_keys", {
  id: text("id").primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => users.id),
  name: text("name").notNull(),
  keyHash: text("key_hash").notNull(),
  keyPrefix: text("key_prefix").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  lastUsedAt: integer("last_used_at", { mode: "timestamp_ms" }),
});

export const envelopes = sqliteTable("envelopes", {
  id: text("id").primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => users.id),
  title: text("title").notNull(),
  status: text("status").notNull(), // draft | sent | completed | voided
  fileName: text("file_name").notNull(),
  filePath: text("file_path").notNull(),
  sealedPath: text("sealed_path"),
  documentHash: text("document_hash").notNull(),
  sealedHash: text("sealed_hash"),
  message: text("message"),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  completedAt: integer("completed_at", { mode: "timestamp_ms" }),
});

export const signers = sqliteTable("signers", {
  id: text("id").primaryKey(),
  envelopeId: text("envelope_id")
    .notNull()
    .references(() => envelopes.id),
  name: text("name").notNull(),
  email: text("email").notNull(),
  orderIndex: integer("order_index").notNull().default(0),
  status: text("status").notNull(), // pending | viewed | signed | declined
  token: text("token").notNull().unique(),
  signUrl: text("sign_url"),
  signedAt: integer("signed_at", { mode: "timestamp_ms" }),
  signatureData: text("signature_data"), // JSON: { type, value, typedName }
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  consentText: text("consent_text"),
});

export const fields = sqliteTable("fields", {
  id: text("id").primaryKey(),
  envelopeId: text("envelope_id")
    .notNull()
    .references(() => envelopes.id),
  signerId: text("signer_id")
    .notNull()
    .references(() => signers.id),
  type: text("type").notNull(), // signature | date | text | initials
  page: integer("page").notNull(),
  x: real("x").notNull(),
  y: real("y").notNull(),
  width: real("width").notNull(),
  height: real("height").notNull(),
  required: integer("required", { mode: "boolean" }).notNull().default(true),
  value: text("value"),
});

export const auditEvents = sqliteTable("audit_events", {
  id: text("id").primaryKey(),
  envelopeId: text("envelope_id")
    .notNull()
    .references(() => envelopes.id),
  signerId: text("signer_id"),
  event: text("event").notNull(),
  detail: text("detail"),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  hash: text("hash").notNull(),
  prevHash: text("prev_hash"),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
});

export const sessions = sqliteTable("sessions", {
  id: text("id").primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => users.id),
  expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
});
