import { sqliteTable, text, integer, real, index } from "drizzle-orm/sqlite-core";

const ts = (name: string) => integer(name, { mode: "timestamp_ms" });
const bool = (name: string) => integer(name, { mode: "boolean" });

/* ------------------------------------------------------------------ conturi */

export const users = sqliteTable("users", {
  id: text("id").primaryKey(),
  email: text("email").notNull().unique(),
  name: text("name").notNull(),
  phone: text("phone"),
  passwordHash: text("password_hash").notNull(),
  emailVerifiedAt: ts("email_verified_at"),
  /** Secret TOTP (base32), criptat cu lib/crypto encryptSecret. */
  totpSecret: text("totp_secret"),
  totpEnabled: bool("totp_enabled").notNull().default(false),
  /** JSON string[] cu hash-uri de coduri de recuperare nefolosite. */
  recoveryCodes: text("recovery_codes"),
  createdAt: ts("created_at").notNull(),
});

export const organizations = sqliteTable("organizations", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  /** Date de facturare (opționale). */
  cui: text("cui"),
  address: text("address"),
  /** personal | business | pro | enterprise */
  plan: text("plan").notNull().default("pro"),
  /** trialing | active | past_due | canceled | free */
  planStatus: text("plan_status").notNull().default("trialing"),
  /** monthly | yearly */
  billingCycle: text("billing_cycle").notNull().default("monthly"),
  seats: integer("seats").notNull().default(1),
  trialEndsAt: ts("trial_ends_at"),
  currentPeriodEnd: ts("current_period_end"),
  stripeCustomerId: text("stripe_customer_id"),
  stripeSubscriptionId: text("stripe_subscription_id"),
  /** Zile între remindere automate implicite (0 = oprit). */
  defaultReminderDays: integer("default_reminder_days").notNull().default(3),
  createdAt: ts("created_at").notNull(),
});

export const memberships = sqliteTable(
  "memberships",
  {
    id: text("id").primaryKey(),
    orgId: text("org_id")
      .notNull()
      .references(() => organizations.id),
    userId: text("user_id")
      .notNull()
      .references(() => users.id),
    /** owner | admin | member */
    role: text("role").notNull(),
    createdAt: ts("created_at").notNull(),
  },
  (t) => [index("memberships_org_idx").on(t.orgId), index("memberships_user_idx").on(t.userId)],
);

export const invitations = sqliteTable("invitations", {
  id: text("id").primaryKey(),
  orgId: text("org_id")
    .notNull()
    .references(() => organizations.id),
  email: text("email").notNull(),
  role: text("role").notNull(),
  token: text("token").notNull().unique(),
  invitedBy: text("invited_by")
    .notNull()
    .references(() => users.id),
  createdAt: ts("created_at").notNull(),
  expiresAt: ts("expires_at").notNull(),
  acceptedAt: ts("accepted_at"),
  revokedAt: ts("revoked_at"),
});

export const sessions = sqliteTable("sessions", {
  id: text("id").primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => users.id),
  /** Organizația activă în această sesiune. */
  orgId: text("org_id").references(() => organizations.id),
  /** true = parola a fost acceptată, dar mai lipsește codul TOTP. */
  twoFactorPending: bool("two_factor_pending").notNull().default(false),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  expiresAt: ts("expires_at").notNull(),
  createdAt: ts("created_at").notNull(),
});

/** Token-uri de unică folosință: resetare parolă, verificare email. */
export const authTokens = sqliteTable("auth_tokens", {
  id: text("id").primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => users.id),
  /** password_reset | email_verify */
  type: text("type").notNull(),
  tokenHash: text("token_hash").notNull().unique(),
  expiresAt: ts("expires_at").notNull(),
  usedAt: ts("used_at"),
  createdAt: ts("created_at").notNull(),
});

export const apiKeys = sqliteTable("api_keys", {
  id: text("id").primaryKey(),
  orgId: text("org_id")
    .notNull()
    .references(() => organizations.id),
  userId: text("user_id")
    .notNull()
    .references(() => users.id),
  name: text("name").notNull(),
  /** live | test — cheile test creează plicuri testMode (nefacturate, filigran TEST). */
  mode: text("mode").notNull().default("live"),
  keyHash: text("key_hash").notNull().unique(),
  keyPrefix: text("key_prefix").notNull(),
  createdAt: ts("created_at").notNull(),
  lastUsedAt: ts("last_used_at"),
  revokedAt: ts("revoked_at"),
});

/* ------------------------------------------------------------------- plicuri */

export const envelopes = sqliteTable(
  "envelopes",
  {
    id: text("id").primaryKey(),
    orgId: text("org_id")
      .notNull()
      .references(() => organizations.id),
    /** Expeditorul. */
    userId: text("user_id")
      .notNull()
      .references(() => users.id),
    title: text("title").notNull(),
    /** draft | sent | completed | declined | voided | expired */
    status: text("status").notNull(),
    message: text("message"),
    /** parallel | sequential */
    signingOrder: text("signing_order").notNull().default("parallel"),
    /** simple | advanced (advanced = confirmare OTP obligatorie la semnare) */
    signatureLevel: text("signature_level").notNull().default("simple"),
    /** JSON string[] */
    tags: text("tags").notNull().default("[]"),
    /** app | api | bulk */
    source: text("source").notNull().default("app"),
    testMode: bool("test_mode").notNull().default(false),
    templateId: text("template_id"),
    bulkBatchId: text("bulk_batch_id"),
    /** Zile între remindere automate (0 = oprit). */
    reminderDays: integer("reminder_days").notNull().default(0),
    lastReminderAt: ts("last_reminder_at"),
    expiresAt: ts("expires_at"),
    sealedPath: text("sealed_path"),
    sealedHash: text("sealed_hash"),
    voidReason: text("void_reason"),
    /** URL la care e redirecționat semnatarul după semnare (semnare încorporată). */
    redirectUrl: text("redirect_url"),
    createdAt: ts("created_at").notNull(),
    sentAt: ts("sent_at"),
    completedAt: ts("completed_at"),
    voidedAt: ts("voided_at"),
  },
  (t) => [
    index("envelopes_org_idx").on(t.orgId, t.createdAt),
    index("envelopes_status_idx").on(t.orgId, t.status),
  ],
);

/** Un plic conține 1–10 documente PDF; la sigilare se unesc într-un singur PDF. */
export const documents = sqliteTable(
  "documents",
  {
    id: text("id").primaryKey(),
    envelopeId: text("envelope_id")
      .notNull()
      .references(() => envelopes.id),
    orderIndex: integer("order_index").notNull().default(0),
    fileName: text("file_name").notNull(),
    /** Calea PDF-ului normalizat (după conversie din imagine/Word, dacă e cazul). */
    filePath: text("file_path").notNull(),
    hash: text("hash").notNull(),
    pageCount: integer("page_count").notNull(),
    sizeBytes: integer("size_bytes").notNull(),
  },
  (t) => [index("documents_env_idx").on(t.envelopeId)],
);

export const signers = sqliteTable(
  "signers",
  {
    id: text("id").primaryKey(),
    envelopeId: text("envelope_id")
      .notNull()
      .references(() => envelopes.id),
    name: text("name").notNull(),
    email: text("email"),
    /** E.164, ex. +40722123456 */
    phone: text("phone"),
    /** signer | cc (cc primește doar copia finală) */
    role: text("role").notNull().default("signer"),
    orderIndex: integer("order_index").notNull().default(0),
    /** pending | notified | viewed | signed | declined */
    status: text("status").notNull(),
    token: text("token").notNull().unique(),
    /** Canalul pe care pleacă invitația: email | sms | whatsapp | link (fără trimitere) */
    channel: text("channel").notNull().default("email"),
    /** Canalul OTP pentru semnătura avansată: sms | whatsapp | email | null */
    otpChannel: text("otp_channel"),
    otpVerifiedAt: ts("otp_verified_at"),
    notifiedAt: ts("notified_at"),
    viewedAt: ts("viewed_at"),
    signedAt: ts("signed_at"),
    /** JSON: { type: drawn|typed|uploaded, value: dataURL|null, typedName } */
    signatureData: text("signature_data"),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    consentText: text("consent_text"),
    declineReason: text("decline_reason"),
    /** Cheia rolului din șablon (dacă plicul vine dintr-un șablon). */
    templateRole: text("template_role"),
  },
  (t) => [index("signers_env_idx").on(t.envelopeId)],
);

export const otpCodes = sqliteTable("otp_codes", {
  id: text("id").primaryKey(),
  signerId: text("signer_id")
    .notNull()
    .references(() => signers.id),
  codeHash: text("code_hash").notNull(),
  channel: text("channel").notNull(),
  destination: text("destination").notNull(),
  attempts: integer("attempts").notNull().default(0),
  expiresAt: ts("expires_at").notNull(),
  usedAt: ts("used_at"),
  createdAt: ts("created_at").notNull(),
});

/**
 * Câmpuri plasate pe document. Coordonatele sunt PROCENTE (0–100) din lățimea /
 * înălțimea paginii, cu originea în colțul stânga-sus. `page` începe de la 1.
 */
export const fields = sqliteTable(
  "fields",
  {
    id: text("id").primaryKey(),
    envelopeId: text("envelope_id")
      .notNull()
      .references(() => envelopes.id),
    documentId: text("document_id")
      .notNull()
      .references(() => documents.id),
    signerId: text("signer_id")
      .notNull()
      .references(() => signers.id),
    /** signature | initials | date | name | text | checkbox | stamp | attachment */
    type: text("type").notNull(),
    page: integer("page").notNull(),
    x: real("x").notNull(),
    y: real("y").notNull(),
    width: real("width").notNull(),
    height: real("height").notNull(),
    required: bool("required").notNull().default(true),
    label: text("label"),
    /** text/date/name: string; checkbox: "true"/"false"; stamp: dataURL; attachment: attachment id */
    value: text("value"),
  },
  (t) => [index("fields_env_idx").on(t.envelopeId)],
);

/** Fișiere încărcate de semnatari în câmpuri de tip attachment. */
export const attachments = sqliteTable("attachments", {
  id: text("id").primaryKey(),
  envelopeId: text("envelope_id")
    .notNull()
    .references(() => envelopes.id),
  signerId: text("signer_id")
    .notNull()
    .references(() => signers.id),
  fieldId: text("field_id"),
  fileName: text("file_name").notNull(),
  filePath: text("file_path").notNull(),
  mimeType: text("mime_type").notNull(),
  hash: text("hash").notNull(),
  sizeBytes: integer("size_bytes").notNull(),
  createdAt: ts("created_at").notNull(),
});

export const auditEvents = sqliteTable(
  "audit_events",
  {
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
    createdAt: ts("created_at").notNull(),
  },
  (t) => [index("audit_env_idx").on(t.envelopeId)],
);

/* ------------------------------------------------------------------ șabloane */

export const templates = sqliteTable(
  "templates",
  {
    id: text("id").primaryKey(),
    orgId: text("org_id")
      .notNull()
      .references(() => organizations.id),
    userId: text("user_id")
      .notNull()
      .references(() => users.id),
    name: text("name").notNull(),
    description: text("description"),
    message: text("message"),
    signingOrder: text("signing_order").notNull().default("parallel"),
    signatureLevel: text("signature_level").notNull().default("simple"),
    /** JSON: Array<{ key: string; label: string; order: number }> */
    roles: text("roles").notNull().default("[]"),
    tags: text("tags").notNull().default("[]"),
    createdAt: ts("created_at").notNull(),
    updatedAt: ts("updated_at").notNull(),
    archivedAt: ts("archived_at"),
  },
  (t) => [index("templates_org_idx").on(t.orgId)],
);

export const templateDocuments = sqliteTable("template_documents", {
  id: text("id").primaryKey(),
  templateId: text("template_id")
    .notNull()
    .references(() => templates.id),
  orderIndex: integer("order_index").notNull().default(0),
  fileName: text("file_name").notNull(),
  filePath: text("file_path").notNull(),
  hash: text("hash").notNull(),
  pageCount: integer("page_count").notNull(),
  sizeBytes: integer("size_bytes").notNull(),
});

export const templateFields = sqliteTable("template_fields", {
  id: text("id").primaryKey(),
  templateId: text("template_id")
    .notNull()
    .references(() => templates.id),
  documentId: text("document_id")
    .notNull()
    .references(() => templateDocuments.id),
  roleKey: text("role_key").notNull(),
  type: text("type").notNull(),
  page: integer("page").notNull(),
  x: real("x").notNull(),
  y: real("y").notNull(),
  width: real("width").notNull(),
  height: real("height").notNull(),
  required: bool("required").notNull().default(true),
  label: text("label"),
});

export const bulkBatches = sqliteTable("bulk_batches", {
  id: text("id").primaryKey(),
  orgId: text("org_id")
    .notNull()
    .references(() => organizations.id),
  userId: text("user_id")
    .notNull()
    .references(() => users.id),
  templateId: text("template_id")
    .notNull()
    .references(() => templates.id),
  name: text("name").notNull(),
  total: integer("total").notNull(),
  created: integer("created").notNull().default(0),
  failed: integer("failed").notNull().default(0),
  /** JSON: Array<{ row: number; error: string }> */
  errors: text("errors").notNull().default("[]"),
  /** processing | done */
  status: text("status").notNull(),
  createdAt: ts("created_at").notNull(),
});

/* ---------------------------------------------------------- webhooks & mesaje */

export const webhooks = sqliteTable("webhooks", {
  id: text("id").primaryKey(),
  orgId: text("org_id")
    .notNull()
    .references(() => organizations.id),
  url: text("url").notNull(),
  /** Secret pentru semnătura HMAC-SHA256 din antetul X-DeAcord-Signature. */
  secret: text("secret").notNull(),
  /** JSON string[]; ["*"] = toate evenimentele. */
  events: text("events").notNull().default('["*"]'),
  active: bool("active").notNull().default(true),
  createdAt: ts("created_at").notNull(),
});

export const webhookDeliveries = sqliteTable(
  "webhook_deliveries",
  {
    id: text("id").primaryKey(),
    webhookId: text("webhook_id")
      .notNull()
      .references(() => webhooks.id),
    event: text("event").notNull(),
    payload: text("payload").notNull(),
    /** pending | delivered | failed */
    status: text("status").notNull(),
    responseCode: integer("response_code"),
    error: text("error"),
    attempts: integer("attempts").notNull().default(0),
    nextAttemptAt: ts("next_attempt_at"),
    createdAt: ts("created_at").notNull(),
  },
  (t) => [index("deliveries_hook_idx").on(t.webhookId)],
);

/** Toate mesajele trimise (email / SMS / WhatsApp). În dev servește drept „outbox”. */
export const messages = sqliteTable(
  "messages",
  {
    id: text("id").primaryKey(),
    orgId: text("org_id"),
    envelopeId: text("envelope_id"),
    signerId: text("signer_id"),
    /** email | sms | whatsapp */
    channel: text("channel").notNull(),
    /** invite | reminder | otp | completed | declined | voided | team_invite | password_reset | email_verify | other */
    kind: text("kind").notNull(),
    recipient: text("recipient").notNull(),
    subject: text("subject"),
    /** Text simplu (SMS/WhatsApp) sau HTML (email). */
    body: text("body").notNull(),
    /** sent | logged (niciun provider configurat) | failed */
    status: text("status").notNull(),
    provider: text("provider"),
    error: text("error"),
    createdAt: ts("created_at").notNull(),
  },
  (t) => [index("messages_org_idx").on(t.orgId, t.createdAt)],
);
