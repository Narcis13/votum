import { appUrl } from "@/lib/paths";
import { WEBHOOK_EVENTS } from "@/lib/webhooks";

/*
 * Specificația OpenAPI 3.1 a API-ului public DeAcord.
 * Sursa de adevăr pentru forme: rutele din src/app/api/** și serializatoarele din
 * src/lib/envelopes/serialize.ts, src/lib/envelopes/signing.ts, src/lib/templates.ts,
 * src/lib/bulk.ts, src/lib/webhooks.ts. Testul tests/platform/openapi.test.ts
 * verifică faptul că fiecare cale/metodă de aici există ca rută și invers.
 */

type Schema = Record<string, unknown>;
const ref = (name: string): Schema => ({ $ref: `#/components/schemas/${name}` });
const str = (description?: string, extra: Schema = {}): Schema => ({ type: "string", ...(description ? { description } : {}), ...extra });
const int = (description?: string, extra: Schema = {}): Schema => ({ type: "integer", ...(description ? { description } : {}), ...extra });
const num = (description?: string, extra: Schema = {}): Schema => ({ type: "number", ...(description ? { description } : {}), ...extra });
const bool = (description?: string): Schema => ({ type: "boolean", ...(description ? { description } : {}) });
const arr = (items: Schema, description?: string, extra: Schema = {}): Schema => ({ type: "array", items, ...(description ? { description } : {}), ...extra });
const obj = (properties: Record<string, Schema>, required: string[] = [], description?: string): Schema => ({
  type: "object",
  properties,
  ...(required.length ? { required } : {}),
  ...(description ? { description } : {}),
});
const nullable = (s: Schema): Schema => ({ anyOf: [s, { type: "null" }] });
const dateTime = (description?: string) => str(description, { format: "date-time" });
const nDateTime = (description?: string) => nullable(dateTime(description));
const enumOf = (values: readonly string[], description?: string) => str(description, { enum: [...values] });
const binary = (description?: string) => str(description, { format: "binary" });
const json = (schema: Schema) => ({ "application/json": { schema } });
const body = (schema: Schema, required = true) => ({ required, content: json(schema) });
const ok = (schema: Schema, description = "OK") => ({ description, content: json(schema) });
const pdf = (description: string) => ({
  description,
  content: { "application/pdf": { schema: binary() } },
});
const pathParam = (name: string, description: string) => ({ name, in: "path", required: true, schema: { type: "string" }, description });
const queryParam = (name: string, schema: Schema, description: string) => ({ name, in: "query", required: false, schema, description });
const errors = (...codes: number[]) => Object.fromEntries(codes.map((c) => [String(c), { $ref: `#/components/responses/E${c}` }]));

type Op = {
  id: string;
  description?: string;
  params?: unknown[];
  body?: unknown;
  responses: Record<string, unknown>;
  security?: unknown[];
};
function op(tag: string, summary: string, o: Op) {
  return {
    tags: [tag],
    summary,
    operationId: o.id,
    ...(o.description ? { description: o.description } : {}),
    ...(o.params ? { parameters: o.params } : {}),
    ...(o.body ? { requestBody: o.body } : {}),
    responses: o.responses,
    ...(o.security ? { security: o.security } : {}),
  };
}

const PUBLIC: unknown[] = [];
const FIELD_TYPES = ["signature", "initials", "date", "name", "text", "checkbox", "stamp", "attachment"] as const;
const ENVELOPE_STATUSES = ["draft", "sent", "completed", "declined", "voided", "expired"] as const;
const SIGNER_STATUSES = ["pending", "notified", "viewed", "signed", "declined"] as const;
const CHANNELS = ["email", "sms", "whatsapp", "link"] as const;
const OTP_CHANNELS = ["sms", "whatsapp", "email"] as const;
const PLAN_LIMITS = [
  "envelopesPerMonth",
  "signersPerEnvelope",
  "documentsPerEnvelope",
  "maxFileMb",
  "templates",
  "signingOrder",
  "advancedSignature",
  "tags",
  "smsWhatsapp",
  "api",
  "bulkSend",
  "webhooks",
  "teams",
  "editAfterSend",
];

/* ================================================================ scheme */

const geometry: Record<string, Schema> = {
  type: enumOf(FIELD_TYPES),
  page: int("Pagina, de la 1", { minimum: 1 }),
  x: num("Procent 0–100 din lățime, de la stânga", { minimum: 0, maximum: 100 }),
  y: num("Procent 0–100 din înălțime, de sus", { minimum: 0, maximum: 100 }),
  width: num("Procent din lățime (> 0)", { exclusiveMinimum: 0, maximum: 100 }),
  height: num("Procent din înălțime (> 0)", { exclusiveMinimum: 0, maximum: 100 }),
  required: bool("Implicit true (checkbox: false)"),
  label: str("Etichetă afișată semnatarului", { maxLength: 200 }),
};
const GEOMETRY_REQUIRED = ["type", "page", "x", "y", "width", "height"];

const settings: Record<string, Schema> = {
  title: str(undefined, { minLength: 1, maxLength: 200 }),
  message: str("Mesaj către semnatari", { maxLength: 2000 }),
  signingOrder: enumOf(["parallel", "sequential"], "sequential = pe rând, după `order` (plan Business+)"),
  signatureLevel: enumOf(["simple", "advanced"], "advanced = confirmare prin cod OTP înainte de semnare (Pro)"),
  tags: arr(str(undefined, { maxLength: 40 }), "Maximum 20 (Business+)", { maxItems: 20 }),
  reminderDays: int("Reamintire automată la fiecare N zile (0 = dezactivat)", { minimum: 0, maximum: 60 }),
  expiresInDays: int("Plicul expiră după N zile de la trimitere", { minimum: 1, maximum: 365 }),
  redirectUrl: str("Unde este trimis semnatarul după semnare (http/https)", { maxLength: 2000 }),
};

const schemas: Record<string, Schema> = {
  /* ---------------------------------------------------------- erori */
  Error: obj(
    {
      error: str("Mesaj în română, potrivit pentru afișare"),
      code: str(
        "Cod stabil. Generale: invalid_request, invalid_json, validation_error, unauthorized, forbidden, session_required, not_found, rate_limited. Plicuri: invalid_state, not_sealed, no_documents, no_signers, invalid_signer, invalid_field, invalid_order, field_required, too_many_files, invalid_document. Semnare: otp_required, otp_invalid, otp_expired, otp_too_many, otp_none, otp_delivery_failed.",
      ),
      attemptsLeft: int("Doar la otp_invalid: încercări rămase"),
      retryAfter: int("Doar la 429: secunde"),
    },
    ["error"],
  ),
  PlanLimitError: obj(
    {
      error: str(),
      code: { type: "string", const: "plan_limit" },
      upgrade: { type: "boolean", const: true },
      limit: enumOf(PLAN_LIMITS, "Limita sau funcția atinsă"),
    },
    ["error", "code", "upgrade"],
  ),

  /* ---------------------------------------------------------- plicuri */
  DocumentUpload: obj(
    {
      fileName: str("Numele afișat (extensia contează la conversie)"),
      contentBase64: str("Conținutul fișierului în base64; este acceptat și un data URL (`data:application/pdf;base64,…`). Sinonime: base64, data, fileBase64."),
    },
    ["contentBase64"],
  ),
  SignerInput: obj(
    {
      name: str(undefined, { minLength: 1, maxLength: 120 }),
      email: str(undefined, { format: "email" }),
      phone: str("E.164 (+40722123456); 07… este normalizat"),
      role: enumOf(["signer", "cc"], "cc = primește doar copia finală. Implicit signer"),
      channel: enumOf(CHANNELS, "Canalul invitației. Implicit: email dacă există, altfel sms, altfel link"),
      otpChannel: nullable(enumOf(OTP_CHANNELS, "Canalul codului OTP (semnătură avansată)")),
      order: int("Ordinea la semnare secvențială (0–1000)", { minimum: 0, maximum: 1000 }),
      templateRole: str("Cheia rolului din șablon (informativ)"),
    },
    ["name"],
  ),
  FieldInput: obj(
    {
      documentIndex: int("Indexul documentului în `documents` (de la 0)", { minimum: 0 }),
      signerIndex: int("Indexul semnatarului în `signers` (de la 0)", { minimum: 0 }),
      ...geometry,
    },
    ["documentIndex", "signerIndex", ...GEOMETRY_REQUIRED],
  ),
  FieldRef: obj(
    {
      documentId: str("ID-ul documentului (sau documentIndex)"),
      documentIndex: int(undefined, { minimum: 0 }),
      signerId: str("ID-ul semnatarului (sau signerIndex)"),
      signerIndex: int(undefined, { minimum: 0 }),
      ...geometry,
    },
    GEOMETRY_REQUIRED,
    "Câmp pe o ciornă existentă: documentul și semnatarul se indică prin ID sau prin index.",
  ),
  EnvelopeCreate: obj(
    {
      ...settings,
      documents: arr(ref("DocumentUpload"), "Maximum 20 de fișiere per cerere"),
      fileBase64: str("Alternativă pentru un singur document (împreună cu fileName)"),
      fileName: str(),
      signers: arr(ref("SignerInput"), "Maximum 100", { maxItems: 100 }),
      fields: arr(ref("FieldInput"), "Maximum 2000", { maxItems: 2000 }),
      send: bool("true = trimite imediat; implicit se creează o ciornă"),
    },
    ["title"],
  ),
  EnvelopeCreateMultipart: obj(
    {
      files: arr(binary(), "Fișierele (câmp repetat; sunt acceptate și file, files[], documents, documents[])"),
      data: str("JSON cu restul câmpurilor din EnvelopeCreate (fără documents). Alternativ, câmpuri individuale:"),
      title: str(),
      message: str(),
      signingOrder: str(),
      signatureLevel: str(),
      redirectUrl: str(),
      signers: str("JSON: SignerInput[]"),
      fields: str("JSON: FieldInput[]"),
      tags: str("JSON sau listă separată prin virgulă"),
      reminderDays: str(),
      expiresInDays: str(),
      send: str("true / 1"),
    },
    ["files"],
  ),
  EnvelopePatch: obj(
    {
      ...settings,
      expiresInDays: nullable(int(undefined, { minimum: 1, maximum: 365 })),
      signers: arr(
        { allOf: [ref("SignerInput"), obj({ id: str("ID-ul unui semnatar existent (păstrează câmpurile lui)") })] },
        "Înlocuiește lista de semnatari",
      ),
      fields: arr(ref("FieldRef"), "Înlocuiește câmpurile"),
      documentOrder: arr(str(), "ID-urile documentelor în noua ordine"),
    },
    [],
    "Ciornă: orice câmp. După trimitere: doar `tags`.",
  ),
  SignerPatch: obj({
    name: str(undefined, { minLength: 1, maxLength: 120 }),
    email: str(),
    phone: str(),
    channel: enumOf(CHANNELS),
    otpChannel: nullable(enumOf(OTP_CHANNELS)),
    order: int(undefined, { minimum: 0, maximum: 1000 }),
    role: enumOf(["signer", "cc"]),
  }),
  EnvelopeDocument: obj({
    id: str(),
    fileName: str(),
    orderIndex: int(),
    pageCount: int(),
    sizeBytes: int(),
    hash: str("SHA-256 al PDF-ului normalizat"),
    url: str("Calea pentru PDF-ul original"),
  }),
  Signer: obj({
    id: str(),
    name: str(),
    email: nullable(str()),
    phone: nullable(str()),
    role: enumOf(["signer", "cc"]),
    orderIndex: int(),
    status: enumOf(SIGNER_STATUSES),
    channel: enumOf(CHANNELS),
    otpChannel: nullable(enumOf(OTP_CHANNELS)),
    otpVerifiedAt: nDateTime(),
    notifiedAt: nDateTime(),
    viewedAt: nDateTime(),
    signedAt: nDateTime(),
    declineReason: nullable(str()),
    ipAddress: nullable(str()),
    userAgent: nullable(str()),
    templateRole: nullable(str()),
    isCurrent: bool("Este rândul lui să semneze"),
    signUrl: nullable(str("Linkul personal de semnare (null pentru cc). Se poate încorpora într-un iframe.")),
  }),
  Field: obj({
    id: str(),
    documentId: str(),
    signerId: str(),
    type: enumOf(FIELD_TYPES),
    page: int(),
    x: num(),
    y: num(),
    width: num(),
    height: num(),
    required: bool(),
    label: nullable(str()),
    value: nullable(str("Valoarea completată (după semnare)")),
  }),
  AuditEvent: obj({
    id: str(),
    event: str("ex. envelope.created, envelope.sent, signer.viewed, otp.verified, signer.signed, envelope.completed"),
    label: str("Descriere în română"),
    detail: nullable(str()),
    signerId: nullable(str()),
    ipAddress: nullable(str()),
    userAgent: nullable(str()),
    hash: str("SHA-256 al evenimentului (include prevHash)"),
    prevHash: nullable(str()),
    createdAt: dateTime(),
  }),
  Envelope: obj({
    id: str(),
    title: str(),
    message: nullable(str()),
    status: enumOf(ENVELOPE_STATUSES),
    signingOrder: enumOf(["parallel", "sequential"]),
    signatureLevel: enumOf(["simple", "advanced"]),
    tags: arr(str()),
    source: enumOf(["app", "api", "bulk"]),
    testMode: bool("Creat cu o cheie de test: nefacturat, filigran TEST"),
    templateId: nullable(str()),
    bulkBatchId: nullable(str()),
    reminderDays: nullable(int()),
    lastReminderAt: nDateTime(),
    expiresAt: nDateTime(),
    redirectUrl: nullable(str()),
    voidReason: nullable(str()),
    sealedHash: nullable(str("SHA-256 al PDF-ului final sigilat")),
    createdAt: dateTime(),
    sentAt: nDateTime(),
    completedAt: nDateTime(),
    voidedAt: nDateTime(),
    sender: obj({ id: str(), name: str(), email: str() }),
    progress: obj({ signed: int(), total: int() }),
    documents: arr(ref("EnvelopeDocument")),
    signers: arr(ref("Signer")),
    fields: arr(ref("Field")),
    attachments: arr(
      obj({ id: str(), signerId: str(), fieldId: nullable(str()), fileName: str(), mimeType: str(), sizeBytes: int(), hash: str(), createdAt: dateTime(), url: str() }),
    ),
    messages: arr(
      obj({ id: str(), signerId: nullable(str()), channel: enumOf(["email", "sms", "whatsapp"]), kind: str(), recipient: str(), subject: nullable(str()), status: enumOf(["sent", "logged", "failed"]), error: nullable(str()), createdAt: dateTime() }),
      "Mesajele trimise (invitații, reamintiri, coduri)",
    ),
    audit: arr(ref("AuditEvent")),
    links: obj({ self: str(), audit: str(), download: nullable(str()), app: str() }),
  }),
  EnvelopeSummary: obj({
    id: str(),
    title: str(),
    status: enumOf(ENVELOPE_STATUSES),
    signatureLevel: str(),
    signingOrder: str(),
    tags: arr(str()),
    source: str(),
    testMode: bool(),
    createdAt: dateTime(),
    sentAt: nDateTime(),
    completedAt: nDateTime(),
    voidedAt: nDateTime(),
    expiresAt: nDateTime(),
    sender: obj({ id: str(), name: str() }),
    documentsCount: int(),
    progress: obj({ signed: int(), total: int() }),
    signers: arr(obj({ id: str(), name: str(), email: nullable(str()), phone: nullable(str()), role: str(), status: str(), orderIndex: int() })),
  }),
  StatusCounts: obj(Object.fromEntries(["all", ...ENVELOPE_STATUSES].map((s) => [s, int()]))),
  EnvelopeList: obj({
    data: arr(ref("EnvelopeSummary")),
    pagination: obj({ page: int(), pageSize: int(), total: int(), totalPages: int() }),
    counts: ref("StatusCounts"),
  }),
  EnvelopeStats: obj({
    plan: obj({ id: str(), name: str() }),
    counts: ref("StatusCounts"),
    awaitingSignatures: int("Semnături în așteptare (plicuri trimise)"),
    averageCompletionHours: nullable(num()),
    thisMonth: obj({
      periodStart: dateTime("1 ale lunii, 00:00 ora României"),
      envelopesSent: int(),
      envelopesLimit: nullable(int()),
      envelopesRemaining: nullable(int()),
      apiSends: int(),
      apiSendsIncluded: int(),
      apiOverage: int(),
      apiOverageRon: num(),
      completed: int(),
    }),
  }),
  ReminderResult: obj({
    signerId: str(),
    name: str(),
    channel: str(),
    status: enumOf(["sent", "logged", "failed", "skipped"], "logged = niciun furnizor configurat (mesajul e doar în outbox)"),
  }),
  AuditResponse: obj({
    envelopeId: str(),
    chain: obj({ ok: bool("Lanțul de hash-uri este intact"), count: int(), brokenAt: nullable(int()) }),
    events: arr(ref("AuditEvent")),
  }),

  /* ---------------------------------------------------------- semnare */
  SigningSession: obj({
    state: enumOf(["ready", "waiting", "signed", "cc", "completed", "declined", "voided", "expired"], "ready = poate semna acum; waiting = nu e încă rândul lui"),
    envelope: obj({
      id: str(),
      title: str(),
      message: nullable(str()),
      status: enumOf(ENVELOPE_STATUSES),
      signatureLevel: str(),
      signingOrder: str(),
      testMode: bool(),
      expiresAt: nDateTime(),
      completedAt: nDateTime(),
      voidReason: nullable(str()),
      redirectUrl: nullable(str()),
      sender: obj({ name: str(), email: str(), organization: str() }),
    }),
    documents: arr(obj({ id: str(), fileName: str(), pageCount: int(), orderIndex: int(), url: str("/api/sign/{token}/documents/{docId}") })),
    signer: obj({
      id: str(),
      name: str(),
      email: nullable(str()),
      phone: nullable(str()),
      role: str(),
      status: enumOf(SIGNER_STATUSES),
      channel: str(),
      viewedAt: nDateTime(),
      signedAt: nDateTime(),
      declineReason: nullable(str()),
      isMyTurn: bool(),
      canSign: bool(),
      otp: obj({ required: bool(), verified: bool(), channel: nullable(str()), destination: nullable(str("Mascat, ex. +40 7** *** 456")) }),
    }),
    fields: arr(
      obj({ id: str(), documentId: str(), type: enumOf(FIELD_TYPES), page: int(), x: num(), y: num(), width: num(), height: num(), required: bool(), label: nullable(str()), value: nullable(str()) }),
      "Doar câmpurile acestui semnatar",
    ),
    attachments: arr(obj({ id: str(), fieldId: nullable(str()), fileName: str(), sizeBytes: int() })),
    signers: arr(obj({ name: str(), status: str(), orderIndex: int(), isYou: bool(), signedAt: nDateTime() })),
    consentText: str("Textul de consimțământ afișat lângă bifă"),
    downloadUrl: nullable(str()),
  }),
  SignRequest: obj(
    {
      signature: obj(
        {
          type: enumOf(["drawn", "typed", "uploaded"]),
          dataUrl: nullable(str("Imagine PNG/JPEG ca data URL (max. 2 MB); obligatorie pentru drawn/uploaded")),
          typedName: str("Numele complet al semnatarului", { minLength: 2, maxLength: 120 }),
        },
        ["type", "typedName"],
      ),
      initials: nullable(str("Data URL PNG/JPEG, dacă există câmpuri de inițiale")),
      fields: {
        type: "object",
        additionalProperties: { anyOf: [{ type: "string" }, { type: "boolean" }, { type: "null" }] },
        description: "{ [fieldId]: valoare } pentru câmpurile text, dată, checkbox",
      },
      consent: { type: "boolean", const: true },
    },
    ["signature", "consent"],
  ),
  SignResult: obj({
    signed: { type: "boolean", const: true },
    signerStatus: { type: "string", const: "signed" },
    envelopeStatus: enumOf(ENVELOPE_STATUSES),
    completed: bool("Toți au semnat; PDF-ul final este (sau va fi imediat) sigilat"),
    redirectUrl: nullable(str()),
    downloadUrl: nullable(str()),
  }),
  OtpSent: obj({
    sent: { type: "boolean", const: true },
    channel: enumOf(OTP_CHANNELS),
    destination: str("Mascat"),
    expiresAt: dateTime(),
    resendAfter: dateTime(),
    devCode: str("Doar în dezvoltare, când canalul nu are furnizor configurat"),
  }),
  SignerAttachment: obj({ id: str(), fieldId: str(), fileName: str(), mimeType: str(), sizeBytes: int(), hash: str() }),

  /* ---------------------------------------------------------- verificare */
  Check: obj({ ok: bool(), label: str(), detail: str() }, ["ok", "label"]),
  VerificationReport: obj({
    verdict: enumOf(["valid", "valid_untrusted", "invalid", "unsigned"], "valid_untrusted = semnătură corectă, dar certificatul nu duce la o ancoră de încredere"),
    summary: str("Rezumat în română"),
    fileSha256: str(),
    signatures: arr(
      obj({
        signerSubject: str(),
        issuerSubject: str(),
        subFilter: nullable(str()),
        signingTime: nDateTime(),
        timestamp: nullable(obj({ genTime: nDateTime(), tsa: nullable(str()), check: ref("Check") })),
        checks: obj(Object.fromEntries(["integrity", "signature", "signingCertificate", "coversWholeFile", "trustedChain"].map((k) => [k, ref("Check")]))),
      }),
    ),
    evidence: nullable(
      obj({
        data: { type: "object", description: "Dovezile încorporate în PDF: plic, documente, semnatari, câmpuri, anexe, audit" },
        checks: obj({ auditChain: ref("Check"), originalDocument: ref("Check") }),
      }),
    ),
  }),

  /* ---------------------------------------------------------- șabloane */
  TemplateRole: obj(
    {
      key: str("Litere mici, cifre, _ (ex. client, garant_principal)", { pattern: "^[a-z][a-z0-9_]{0,31}$" }),
      label: str(),
      order: int(),
    },
    ["key", "label", "order"],
  ),
  TemplateRoleInput: obj({ key: str("Opțional; derivată din etichetă"), label: str(), order: int() }, ["label"]),
  TemplateField: obj(
    {
      id: str(),
      documentId: str(),
      roleKey: str(),
      ...geometry,
      label: nullable(str()),
    },
    ["documentId", "roleKey", ...GEOMETRY_REQUIRED],
  ),
  TemplateDocument: obj({ id: str(), fileName: str(), orderIndex: int(), pageCount: int(), sizeBytes: int(), hash: str(), url: str() }),
  Template: obj({
    id: str(),
    name: str(),
    description: nullable(str()),
    message: nullable(str()),
    signingOrder: enumOf(["parallel", "sequential"]),
    signatureLevel: enumOf(["simple", "advanced"]),
    roles: arr(ref("TemplateRole")),
    tags: arr(str()),
    createdBy: str(),
    createdAt: dateTime(),
    updatedAt: dateTime(),
    archivedAt: nDateTime(),
    documents: arr(ref("TemplateDocument")),
    fields: arr(ref("TemplateField")),
  }),
  TemplateSummary: obj({
    id: str(),
    name: str(),
    description: nullable(str()),
    signingOrder: str(),
    signatureLevel: str(),
    roles: arr(ref("TemplateRole")),
    tags: arr(str()),
    documentCount: int(),
    pageCount: int(),
    fieldCount: int(),
    createdBy: str(),
    createdAt: dateTime(),
    updatedAt: dateTime(),
    archivedAt: nDateTime(),
  }),
  TemplateMeta: obj({
    name: str(undefined, { minLength: 1, maxLength: 200 }),
    description: str(),
    message: str(),
    signingOrder: enumOf(["parallel", "sequential"]),
    signatureLevel: enumOf(["simple", "advanced"]),
    roles: arr(ref("TemplateRoleInput"), "Implicit un singur rol: { key: semnatar, label: Semnatar }"),
    tags: arr(str()),
  }),
  TemplateSigner: obj(
    {
      role: str("Cheia rolului din șablon"),
      name: str(),
      email: str(),
      phone: str(),
      channel: enumOf(CHANNELS),
      otpChannel: nullable(enumOf(OTP_CHANNELS)),
    },
    ["role", "name"],
  ),
  TemplateSendResult: obj({
    envelopeId: str(),
    status: enumOf(["draft", "sent"]),
    signers: arr(obj({ id: str(), name: str(), email: nullable(str()), phone: nullable(str()), signUrl: str() })),
  }),

  /* ---------------------------------------------------------- bulk */
  BulkSigner: obj({ name: str(), email: str(), phone: str(), channel: enumOf(CHANNELS) }, ["name"]),
  BulkRequest: obj(
    {
      templateId: str(),
      name: str("Numele lotului"),
      rows: arr(
        { type: "object", description: "Un rând = un plic. Chei: cheile rolurilor (→ BulkSigner); opțional title, message.", additionalProperties: ref("BulkSigner") },
        "Maximum 500",
      ),
      csv: str("Alternativ: conținutul CSV ca text"),
    },
    ["templateId"],
  ),
  BulkMultipart: obj({ templateId: str(), name: str(), file: binary("CSV, max. 2 MB") }, ["templateId", "file"]),
  BulkPreview: obj({
    total: int(),
    valid: int(),
    invalid: int(),
    columns: arr(str()),
    ignoredColumns: arr(str()),
    rows: arr(obj({ row: int("1 = primul rând de date"), title: str(), signers: arr(obj({ role: str(), name: str(), email: str(), phone: str(), channel: str() })), errors: arr(str()) })),
  }),
  BulkBatch: obj({
    id: str(),
    name: str(),
    templateId: str(),
    templateName: nullable(str()),
    status: enumOf(["processing", "done"]),
    total: int(),
    created: int(),
    failed: int(),
    processed: int(),
    errors: arr(obj({ row: int(), error: str() })),
    createdBy: str(),
    createdAt: dateTime(),
    envelopes: arr(obj({ id: str(), title: str(), status: str(), createdAt: dateTime() }), "Doar la GET /api/v1/bulk/{id}"),
  }),

  /* ---------------------------------------------------------- cont, webhook-uri */
  Me: obj({
    user: obj({ id: str(), name: str(), email: str(), phone: nullable(str()), emailVerified: bool(), totpEnabled: bool(), createdAt: dateTime() }),
    org: obj({
      id: str(),
      name: str(),
      cui: nullable(str()),
      address: nullable(str()),
      plan: enumOf(["personal", "business", "pro", "enterprise"]),
      planStatus: enumOf(["trialing", "active", "past_due", "canceled", "free"]),
      billingCycle: enumOf(["monthly", "yearly"]),
      seats: int(),
      trialEndsAt: nDateTime(),
      currentPeriodEnd: nDateTime(),
      defaultReminderDays: int(),
    }),
    role: enumOf(["owner", "admin", "member"]),
    orgs: arr(obj({ id: str(), name: str(), role: str() })),
    plan: { type: "object", description: "Planul efectiv: id, name, limits, features" },
    usage: obj({
      periodStart: dateTime("1 ale lunii, 00:00 ora României"),
      envelopesThisMonth: int(),
      apiSendsThisMonth: int(),
      templates: int(),
      members: int(),
      pendingInvitations: int(),
      seats: int(),
      limits: obj({ envelopesPerMonth: nullable(int()), apiSendsIncluded: int(), templates: nullable(int()) }),
      apiOverage: int(),
    }),
    via: enumOf(["session", "apikey"]),
    testMode: bool(),
  }),
  Webhook: obj({
    id: str(),
    url: str(),
    events: arr(enumOf(["*", ...WEBHOOK_EVENTS])),
    active: bool(),
    createdAt: dateTime(),
    lastDelivery: nullable(ref("WebhookDelivery")),
  }),
  WebhookWithSecret: {
    allOf: [ref("Webhook"), obj({ secret: str("whsec_… — afișat o singură dată") }, ["secret"])],
  },
  WebhookDelivery: obj({
    id: str(),
    webhookId: str(),
    event: str(),
    status: enumOf(["pending", "delivered", "failed"]),
    responseCode: nullable(int()),
    error: nullable(str()),
    attempts: int(),
    nextAttemptAt: nDateTime(),
    createdAt: dateTime(),
    payload: ref("WebhookPayload"),
  }),
  WebhookSigner: obj({
    id: str(),
    name: str(),
    email: nullable(str()),
    phone: nullable(str()),
    role: enumOf(["signer", "cc"]),
    status: enumOf(SIGNER_STATUSES),
    orderIndex: int(),
    signedAt: nDateTime(),
  }),
  WebhookEnvelopeData: obj(
    {
      envelope: obj({
        id: str(),
        title: str(),
        status: enumOf(ENVELOPE_STATUSES),
        signatureLevel: str(),
        signingOrder: str(),
        source: str(),
        testMode: bool(),
        tags: arr(str()),
        templateId: nullable(str()),
        bulkBatchId: nullable(str()),
        createdAt: dateTime(),
        sentAt: nDateTime(),
        completedAt: nDateTime(),
        voidedAt: nDateTime(),
        expiresAt: nDateTime(),
        sealedHash: nullable(str()),
      }),
      signer: nullable({ ...ref("WebhookSigner"), description: "Semnatarul care a declanșat evenimentul (viewed, signed, declined); altfel null" }),
      signers: arr(ref("WebhookSigner")),
      reason: nullable(str("Motivul (declined, voided)")),
      links: obj({ api: str(), app: str(), download: nullable(str("Doar la completed")) }),
    },
    ["envelope", "signer", "signers", "reason", "links"],
  ),
  WebhookPayload: obj(
    {
      id: str("ID-ul livrării (whd_…); folosește-l pentru idempotență"),
      type: enumOf([...WEBHOOK_EVENTS, "ping"]),
      createdAt: dateTime(),
      data: {
        description: "envelope.* → WebhookEnvelopeData; ping → { message, webhookId }",
        anyOf: [ref("WebhookEnvelopeData"), obj({ message: str(), webhookId: str() })],
      },
    },
    ["id", "type", "createdAt", "data"],
  ),
};

/* ================================================================ căi */

const T = "Șabloane";
const BULK = "Trimitere în masă";
const ENV = "Plicuri";
const SIGN = "Semnare (publică)";
const VERIFY = "Verificare";
const ACCOUNT = "Cont și webhook-uri";
const OPS = "Operare";

const envId = pathParam("id", "ID-ul plicului (env_…)");
const tplId = pathParam("id", "ID-ul șablonului (tpl_…)");
const docId = pathParam("docId", "ID-ul documentului");
const signerId = pathParam("signerId", "ID-ul semnatarului (sgn_…)");
const token = pathParam("token", "Tokenul personal din linkul de semnare");
const hookId = pathParam("id", "ID-ul webhook-ului (whk_…)");

const envelopeOk = (description = "Plicul actualizat") => ok(ref("Envelope"), description);
const uploads = (jsonSchema: Schema, multipartSchema: Schema) => ({
  required: true,
  content: { "application/json": { schema: jsonSchema }, "multipart/form-data": { schema: multipartSchema } },
});
const docUpload = uploads(
  obj({ documents: arr(ref("DocumentUpload")) }, ["documents"]),
  obj({ files: arr(binary(), "Câmp repetat") }, ["files"]),
);

const paths: Record<string, Record<string, unknown>> = {
  /* ---------------------------------------------------------- plicuri */
  "/api/v1/envelopes": {
    get: op(ENV, "Listează plicurile", {
      id: "listEnvelopes",
      params: [
        queryParam("q", str(), "Caută în titlu, ID, numele/emailul/telefonul semnatarilor"),
        queryParam("status", str(), "Listă separată prin virgulă: draft,sent,completed,declined,voided,expired (in_progress = sent)"),
        queryParam("tag", str(), "O etichetă"),
        queryParam("page", int(undefined, { minimum: 1, default: 1 }), "Pagina"),
        queryParam("pageSize", int(undefined, { minimum: 1, maximum: 100, default: 20 }), "Rezultate pe pagină"),
        queryParam("sort", enumOf(["created_desc", "created_asc", "updated_desc"]), "Implicit created_desc"),
      ],
      responses: { "200": ok(ref("EnvelopeList")), ...errors(400, 401, 402) },
    }),
    post: op(ENV, "Creează un plic (ciornă sau trimis)", {
      id: "createEnvelope",
      description:
        "JSON cu documente în base64 sau multipart cu fișiere. Implicit se creează o ciornă; cu `send: true` plicul este trimis imediat (necesită cel puțin un document și un semnatar, iar fiecare semnatar are nevoie de datele de contact cerute de canalul lui: 400 no_documents / no_signers / invalid_signer). Cu o cheie `deacord_test_…` plicul este în mod test. Documentele sunt convertite în PDF (imagini; Word/Excel dacă serverul are LibreOffice).",
      body: uploads(ref("EnvelopeCreate"), ref("EnvelopeCreateMultipart")),
      responses: { "201": ok(ref("Envelope"), "Plicul creat (detaliu complet, cu signUrl pentru fiecare semnatar)"), ...errors(400, 401, 402, 429) },
    }),
  },
  "/api/v1/envelopes/stats": {
    get: op(ENV, "Statistici și consumul lunii", { id: "envelopeStats", responses: { "200": ok(ref("EnvelopeStats")), ...errors(401, 402) } }),
  },
  "/api/v1/envelopes/{id}": {
    get: op(ENV, "Detaliul plicului", { id: "getEnvelope", params: [envId], responses: { "200": ok(ref("Envelope")), ...errors(401, 402, 404) } }),
    patch: op(ENV, "Modifică plicul", {
      id: "updateEnvelope",
      params: [envId],
      body: body(ref("EnvelopePatch")),
      responses: { "200": envelopeOk(), ...errors(400, 401, 402, 404, 409) },
    }),
    delete: op(ENV, "Șterge o ciornă", {
      id: "deleteEnvelope",
      description: "Doar ciornele pot fi șterse; plicurile trimise rămân pentru audit (409).",
      params: [envId],
      responses: { "200": ok(obj({ id: str(), deleted: { type: "boolean", const: true } })), ...errors(401, 404, 409) },
    }),
  },
  "/api/v1/envelopes/{id}/send": {
    post: op(ENV, "Trimite ciorna", { id: "sendEnvelope", params: [envId], responses: { "200": envelopeOk("Plicul trimis"), ...errors(400, 401, 402, 404, 409) } }),
  },
  "/api/v1/envelopes/{id}/void": {
    post: op(ENV, "Anulează plicul", {
      id: "voidEnvelope",
      params: [envId],
      body: body(obj({ reason: str("Minimum 3 caractere", { minLength: 3, maxLength: 1000 }) }, ["reason"])),
      responses: { "200": envelopeOk("Plicul anulat"), ...errors(400, 401, 404, 409) },
    }),
  },
  "/api/v1/envelopes/{id}/remind": {
    post: op(ENV, "Trimite o reamintire", {
      id: "remindEnvelope",
      description: "Fără `signerId`: tuturor semnatarilor la rând care n-au semnat.",
      params: [envId],
      body: body(obj({ signerId: str() }), false),
      responses: { "200": ok(obj({ results: arr(ref("ReminderResult")) })), ...errors(401, 404, 409) },
    }),
  },
  "/api/v1/envelopes/{id}/duplicate": {
    post: op(ENV, "Duplică plicul ca ciornă nouă", { id: "duplicateEnvelope", params: [envId], responses: { "201": ok(ref("Envelope"), "Ciorna nouă"), ...errors(401, 402, 404) } }),
  },
  "/api/v1/envelopes/{id}/signers": {
    post: op(ENV, "Adaugă un semnatar", {
      id: "addSigner",
      description: "Pe ciornă sau pe un plic trimis (după trimitere: plan cu editare după trimitere; noul semnatar primește invitația).",
      params: [envId],
      body: body(ref("SignerInput")),
      responses: { "201": envelopeOk(), ...errors(400, 401, 402, 404, 409) },
    }),
  },
  "/api/v1/envelopes/{id}/signers/{signerId}": {
    patch: op(ENV, "Modifică un semnatar", {
      id: "updateSigner",
      description: "După trimitere, schimbarea emailului/telefonului generează un link nou (cel vechi nu mai funcționează).",
      params: [envId, signerId],
      body: body(ref("SignerPatch")),
      responses: { "200": envelopeOk(), ...errors(400, 401, 402, 404, 409) },
    }),
    delete: op(ENV, "Elimină un semnatar", { id: "removeSigner", params: [envId, signerId], responses: { "200": envelopeOk(), ...errors(401, 404, 409) } }),
  },
  "/api/v1/envelopes/{id}/signers/{signerId}/resend": {
    post: op(ENV, "Retrimite linkul unui semnatar", {
      id: "resendSignerLink",
      params: [envId, signerId],
      body: body(obj({ rotateToken: bool("true = link nou; cel vechi este invalidat") }), false),
      responses: {
        "200": ok(obj({ delivery: enumOf(["sent", "logged", "failed", "skipped"]), envelope: ref("Envelope") })),
        ...errors(401, 404, 409),
      },
    }),
  },
  "/api/v1/envelopes/{id}/documents": {
    post: op(ENV, "Adaugă documente (ciornă)", { id: "addEnvelopeDocuments", params: [envId], body: docUpload, responses: { "201": envelopeOk(), ...errors(400, 401, 402, 404, 409) } }),
  },
  "/api/v1/envelopes/{id}/documents/{docId}": {
    get: op(ENV, "PDF-ul original al unui document", { id: "getEnvelopeDocument", params: [envId, docId], responses: { "200": pdf("PDF (inline)"), ...errors(401, 404) } }),
    delete: op(ENV, "Elimină un document (ciornă)", { id: "removeEnvelopeDocument", params: [envId, docId], responses: { "200": envelopeOk(), ...errors(401, 404, 409) } }),
  },
  "/api/v1/envelopes/{id}/fields": {
    put: op(ENV, "Înlocuiește câmpurile (ciornă)", {
      id: "setEnvelopeFields",
      params: [envId],
      body: body(obj({ fields: arr(ref("FieldRef"), "Maximum 2000") }, ["fields"])),
      responses: { "200": envelopeOk(), ...errors(400, 401, 404, 409) },
    }),
  },
  "/api/v1/envelopes/{id}/attachments/{attachmentId}": {
    get: op(ENV, "Descarcă o anexă încărcată de un semnatar", {
      id: "getEnvelopeAttachment",
      params: [envId, pathParam("attachmentId", "ID-ul anexei")],
      responses: { "200": { description: "Fișierul (PDF, JPG sau PNG)", content: { "application/octet-stream": { schema: binary() } } }, ...errors(401, 404) },
    }),
  },
  "/api/v1/envelopes/{id}/download": {
    get: op(ENV, "PDF-ul final sigilat (PAdES)", {
      id: "downloadEnvelope",
      description: "Disponibil după `completed` (altfel 409 `not_sealed`). Antetul `X-DeAcord-SHA256` conține hash-ul fișierului. Descărcarea este înregistrată în audit.",
      params: [envId],
      responses: { "200": pdf("PDF sigilat (attachment)"), ...errors(401, 404, 409) },
    }),
  },
  "/api/v1/envelopes/{id}/audit": {
    get: op(ENV, "Jurnalul de audit și verificarea lanțului", { id: "envelopeAudit", params: [envId], responses: { "200": ok(ref("AuditResponse")), ...errors(401, 404) } }),
  },

  /* ---------------------------------------------------------- verificare */
  "/api/v1/verify": {
    post: op(VERIFY, "Verifică un PDF sigilat (public)", {
      id: "verifyPdf",
      security: PUBLIC,
      description: "Fără autentificare; nu se stochează nimic. Maximum 30 MB. Opțional `original` = documentul inițial, pentru comparație. Limită: 30 de cereri pe minut per IP.",
      body: {
        required: true,
        content: {
          "multipart/form-data": { schema: obj({ file: binary("PDF-ul semnat"), original: binary("Opțional: PDF-ul original") }, ["file"]) },
          "application/pdf": { schema: binary() },
        },
      },
      responses: { "200": ok(ref("VerificationReport")), ...errors(400, 429) },
    }),
  },
  "/api/v1/trust-anchors": {
    get: op(VERIFY, "Certificatul rădăcină (PEM) pentru verificare offline", {
      id: "trustAnchors",
      security: PUBLIC,
      description: "Antetul `X-DeAcord-Seal-Mode` indică sursa certificatului de sigilare (ex. dev sau p12).",
      responses: { "200": { description: "PEM", content: { "application/x-pem-file": { schema: str() } } } },
    }),
  },

  /* ---------------------------------------------------------- șabloane */
  "/api/v1/templates": {
    get: op(T, "Listează șabloanele", {
      id: "listTemplates",
      params: [
        queryParam("q", str(), "Caută în nume, descriere, etichete"),
        queryParam("archived", enumOf(["1", "0"]), "1 = doar cele arhivate"),
        queryParam("limit", int(undefined, { maximum: 200, default: 50 }), "Rezultate"),
        queryParam("offset", int(undefined, { default: 0 }), "Deplasament"),
      ],
      responses: { "200": ok(obj({ data: arr(ref("TemplateSummary")), total: int(), limit: int(), offset: int() })), ...errors(401, 402) },
    }),
    post: op(T, "Creează un șablon", {
      id: "createTemplate",
      description: "Maximum 10 fișiere. Respectă limita de șabloane a planului (402).",
      body: uploads(
        { allOf: [ref("TemplateMeta"), obj({ documents: arr(ref("DocumentUpload")) }, ["name", "documents"])] },
        obj({ name: str(), description: str(), message: str(), signingOrder: str(), signatureLevel: str(), roles: str("JSON: TemplateRoleInput[]"), tags: str("JSON sau listă cu virgulă"), files: arr(binary()) }, ["name", "files"]),
      ),
      responses: { "201": ok(ref("Template")), ...errors(400, 401, 402) },
    }),
  },
  "/api/v1/templates/{id}": {
    get: op(T, "Detaliul șablonului", { id: "getTemplate", params: [tplId], responses: { "200": ok(ref("Template")), ...errors(401, 404) } }),
    patch: op(T, "Modifică șablonul", {
      id: "updateTemplate",
      description: "Rolurile eliminate își pierd câmpurile. `archived: false` verifică limita de șabloane.",
      params: [tplId],
      body: body({ allOf: [ref("TemplateMeta"), obj({ archived: bool() })] }),
      responses: { "200": ok(ref("Template")), ...errors(400, 401, 402, 404) },
    }),
    delete: op(T, "Șterge șablonul", {
      id: "deleteTemplate",
      description: "Un șablon folosit într-o trimitere în masă este arhivat, nu șters.",
      params: [tplId],
      responses: { "200": ok(obj({ ok: bool(), deleted: bool(), archived: bool() })), ...errors(401, 404) },
    }),
  },
  "/api/v1/templates/{id}/fields": {
    get: op(T, "Câmpurile șablonului", { id: "listTemplateFields", params: [tplId], responses: { "200": ok(obj({ data: arr(ref("TemplateField")) })), ...errors(401, 404) } }),
    put: op(T, "Înlocuiește câmpurile șablonului", {
      id: "setTemplateFields",
      params: [tplId],
      body: body(obj({ fields: arr(ref("TemplateField"), "Maximum 500; `id` se ignoră") }, ["fields"])),
      responses: { "200": ok(ref("Template")), ...errors(400, 401, 404) },
    }),
  },
  "/api/v1/templates/{id}/documents": {
    post: op(T, "Adaugă documente la șablon", { id: "addTemplateDocuments", params: [tplId], body: docUpload, responses: { "201": ok(ref("Template")), ...errors(400, 401, 402, 404) } }),
  },
  "/api/v1/templates/{id}/documents/{docId}": {
    get: op(T, "PDF-ul unui document din șablon", {
      id: "getTemplateDocument",
      params: [tplId, docId, queryParam("download", enumOf(["1"]), "1 = attachment")],
      responses: { "200": pdf("PDF"), ...errors(401, 404) },
    }),
    delete: op(T, "Elimină un document (și câmpurile lui)", { id: "removeTemplateDocument", params: [tplId, docId], responses: { "200": ok(ref("Template")), ...errors(400, 401, 404) } }),
  },
  "/api/v1/templates/{id}/duplicate": {
    post: op(T, "Duplică șablonul", { id: "duplicateTemplate", params: [tplId], responses: { "201": ok(ref("Template")), ...errors(401, 402, 404) } }),
  },
  "/api/v1/templates/{id}/send": {
    post: op(T, "Trimite un plic din șablon", {
      id: "sendFromTemplate",
      description: "Fiecare rol primește exact o persoană; câmpurile rolului îi revin. Implicit trimis imediat. Prin cheie API, sursa plicului este `api`.",
      params: [tplId],
      body: body(
        obj(
          {
            title: str("Implicit: numele șablonului"),
            message: str("Implicit: mesajul șablonului"),
            signers: arr(ref("TemplateSigner")),
            tags: arr(str()),
            send: bool("Implicit true"),
            reminderDays: int(),
            expiresInDays: int(),
            redirectUrl: str(),
          },
          ["signers"],
        ),
      ),
      responses: { "201": ok(ref("TemplateSendResult")), ...errors(400, 401, 402, 404) },
    }),
  },
  "/api/v1/templates/{id}/csv-sample": {
    get: op(T, "CSV exemplu pentru trimiterea în masă", {
      id: "templateCsvSample",
      params: [tplId],
      responses: { "200": { description: "CSV cu `;`, UTF-8 cu BOM", content: { "text/csv": { schema: str() } } }, ...errors(401, 404) },
    }),
  },

  /* ---------------------------------------------------------- bulk */
  "/api/v1/bulk": {
    get: op(BULK, "Listează trimiterile în masă", {
      id: "listBulk",
      params: [queryParam("limit", int(), "Implicit 50"), queryParam("offset", int(), "Implicit 0")],
      responses: { "200": ok(obj({ data: arr(ref("BulkBatch")) })), ...errors(401, 402) },
    }),
    post: op(BULK, "Pornește o trimitere în masă", {
      id: "startBulk",
      description: "Un plic per rând (sursa `bulk`), maximum 500 de rânduri, procesare în fundal. Dacă limita lunară se atinge, rândurile rămase sunt marcate „Neprocesat”. Plan Pro.",
      body: uploads(ref("BulkRequest"), ref("BulkMultipart")),
      responses: { "202": ok(ref("BulkBatch"), "Acceptat"), ...errors(400, 401, 402, 404) },
    }),
  },
  "/api/v1/bulk/preview": {
    post: op(BULK, "Validează rândurile fără să trimită", { id: "previewBulk", body: uploads(ref("BulkRequest"), ref("BulkMultipart")), responses: { "200": ok(ref("BulkPreview")), ...errors(400, 401, 402, 404) } }),
  },
  "/api/v1/bulk/{id}": {
    get: op(BULK, "Progresul unui lot", { id: "getBulk", params: [pathParam("id", "ID-ul lotului (blk_…)")], responses: { "200": ok(ref("BulkBatch")), ...errors(401, 404) } }),
  },

  /* ---------------------------------------------------------- semnare */
  "/api/sign/{token}": {
    get: op(SIGN, "Sesiunea de semnare", {
      id: "signSession",
      security: PUBLIC,
      description: "Tokenul din link este credențiala. 404 dacă linkul nu e valid sau a fost înlocuit. Limită: 120/min.",
      params: [token],
      responses: { "200": ok(ref("SigningSession")), ...errors(404, 429) },
    }),
  },
  "/api/sign/{token}/view": {
    post: op(SIGN, "Marchează prima deschidere", {
      id: "signView",
      security: PUBLIC,
      description: "Prima apelare înregistrează evenimentul în audit și emite webhook-ul envelope.viewed.",
      params: [token],
      responses: { "200": ok(obj({ viewed: { type: "boolean", const: true } })), ...errors(404, 429) },
    }),
  },
  "/api/sign/{token}/documents/{docId}": {
    get: op(SIGN, "PDF-ul de semnat", { id: "signDocument", security: PUBLIC, params: [token, docId], responses: { "200": pdf("PDF (inline)"), ...errors(404, 429) } }),
  },
  "/api/sign/{token}/otp": {
    post: op(SIGN, "Trimite codul OTP", {
      id: "signOtpSend",
      security: PUBLIC,
      description: "Doar pentru semnătura avansată. Limită: 6 coduri / 10 minute.",
      params: [token],
      responses: { "200": ok(ref("OtpSent")), ...errors(400, 404, 409, 429, 502) },
    }),
  },
  "/api/sign/{token}/otp/verify": {
    post: op(SIGN, "Verifică codul OTP", {
      id: "signOtpVerify",
      security: PUBLIC,
      description: "Erori: otp_invalid (cu attemptsLeft), otp_expired, otp_too_many, otp_none.",
      params: [token],
      body: body(obj({ code: str("6 cifre") }, ["code"])),
      responses: { "200": ok(obj({ verified: { type: "boolean", const: true }, verifiedAt: dateTime() })), ...errors(400, 404, 409, 429) },
    }),
  },
  "/api/sign/{token}/attachments": {
    post: op(SIGN, "Încarcă o anexă pentru un câmp de tip attachment", {
      id: "signAttachment",
      security: PUBLIC,
      params: [token],
      body: { required: true, content: { "multipart/form-data": { schema: obj({ file: binary("PDF, JPG sau PNG, max. 10 MB"), fieldId: str() }, ["file", "fieldId"]) } } },
      responses: { "201": ok(ref("SignerAttachment")), ...errors(400, 404, 409, 429) },
    }),
  },
  "/api/sign/{token}/sign": {
    post: op(SIGN, "Semnează", {
      id: "signSubmit",
      security: PUBLIC,
      description: "Semnătură avansată: necesită OTP verificat (400 otp_required). Câmpurile obligatorii trebuie completate (400 field_required).",
      params: [token],
      body: body(ref("SignRequest")),
      responses: { "200": ok(ref("SignResult")), ...errors(400, 404, 409, 429) },
    }),
  },
  "/api/sign/{token}/decline": {
    post: op(SIGN, "Refuză semnarea", {
      id: "signDecline",
      security: PUBLIC,
      params: [token],
      body: body(obj({ reason: str("Minimum 3 caractere", { minLength: 3, maxLength: 1000 }) }, ["reason"])),
      responses: { "200": ok(obj({ declined: { type: "boolean", const: true }, envelopeStatus: enumOf(ENVELOPE_STATUSES) })), ...errors(400, 404, 409, 429) },
    }),
  },
  "/api/sign/{token}/download": {
    get: op(SIGN, "PDF-ul final (după ce au semnat toți)", { id: "signDownload", security: PUBLIC, params: [token], responses: { "200": pdf("PDF sigilat"), ...errors(404, 409, 429) } }),
  },

  /* ---------------------------------------------------------- cont și webhook-uri */
  "/api/account/me": {
    get: op(ACCOUNT, "Contul, organizația, planul și consumul", { id: "getMe", responses: { "200": ok(ref("Me")), ...errors(401) } }),
    patch: op(ACCOUNT, "Modifică profilul (doar din aplicație)", {
      id: "updateMe",
      security: [{ SessionCookie: [] }],
      body: body(obj({ name: str(undefined, { minLength: 1, maxLength: 120 }), phone: nullable(str("E.164; null șterge numărul")) })),
      responses: { "200": ok(obj({ ok: bool(), user: { type: "object" } })), ...errors(400, 401, 403) },
    }),
  },
  "/api/account/webhooks": {
    get: op(ACCOUNT, "Listează webhook-urile", {
      id: "listWebhooks",
      responses: { "200": ok(obj({ data: arr(ref("Webhook")), availableEvents: arr(str()), webhooksEnabled: bool() })), ...errors(401, 403) },
    }),
    post: op(ACCOUNT, "Creează un webhook", {
      id: "createWebhook",
      description: "URL public http/https (adresele private sunt refuzate în producție). Maximum 10 per organizație. Administratori; plan Pro.",
      body: body(obj({ url: str(), events: arr(enumOf(["*", ...WEBHOOK_EVENTS]), "Implicit toate"), active: bool() }, ["url"])),
      responses: { "201": ok(ref("WebhookWithSecret")), ...errors(400, 401, 402, 403) },
    }),
  },
  "/api/account/webhooks/{id}": {
    get: op(ACCOUNT, "Detaliul unui webhook", { id: "getWebhook", params: [hookId], responses: { "200": ok(ref("Webhook")), ...errors(401, 403, 404) } }),
    patch: op(ACCOUNT, "Modifică un webhook", {
      id: "updateWebhook",
      params: [hookId],
      body: body(obj({ url: str(), events: arr(str()), active: bool() })),
      responses: { "200": ok(ref("Webhook")), ...errors(400, 401, 402, 403, 404) },
    }),
    delete: op(ACCOUNT, "Șterge un webhook", { id: "deleteWebhook", params: [hookId], responses: { "200": ok(obj({ ok: bool() })), ...errors(401, 403, 404) } }),
  },
  "/api/account/webhooks/{id}/rotate-secret": {
    post: op(ACCOUNT, "Generează un secret nou", { id: "rotateWebhookSecret", params: [hookId], responses: { "200": ok(ref("WebhookWithSecret")), ...errors(401, 402, 403, 404) } }),
  },
  "/api/account/webhooks/{id}/test": {
    post: op(ACCOUNT, "Trimite un eveniment ping", { id: "testWebhook", params: [hookId], responses: { "200": ok(ref("WebhookDelivery")), ...errors(401, 402, 403, 404) } }),
  },
  "/api/account/webhooks/{id}/deliveries": {
    get: op(ACCOUNT, "Istoricul livrărilor", {
      id: "listWebhookDeliveries",
      params: [hookId, queryParam("limit", int(undefined, { maximum: 200 }), "Implicit 50"), queryParam("status", enumOf(["pending", "delivered", "failed"]), "Filtru")],
      responses: { "200": ok(obj({ data: arr(ref("WebhookDelivery")) })), ...errors(401, 403, 404) },
    }),
  },
  "/api/account/webhooks/{id}/deliveries/{deliveryId}/redeliver": {
    post: op(ACCOUNT, "Retrimite o livrare", {
      id: "redeliverWebhook",
      params: [hookId, pathParam("deliveryId", "ID-ul livrării (whd_…)")],
      responses: { "200": ok(ref("WebhookDelivery")), ...errors(401, 402, 403, 404) },
    }),
  },

  /* ---------------------------------------------------------- operare */
  "/api/cron/tick": {
    post: op(OPS, "Rulează sarcinile periodice", {
      id: "cronTick",
      description: "Pentru planificatoare externe: expirări, reamintiri, sigilări restante, reîncercări webhook. 503 dacă CRON_SECRET nu este configurat.",
      security: [{ CronSecret: [] }],
      responses: {
        "200": ok(
          obj({
            startedAt: dateTime(),
            durationMs: int(),
            expired: int(),
            reminded: int(),
            sealed: int(),
            webhooksRetried: int(),
            errors: arr(str()),
            skipped: bool("O rulare era deja în curs"),
          }),
        ),
        ...errors(401, 503),
      },
    }),
  },
};

const errorResponses: Record<string, unknown> = Object.fromEntries(
  (
    [
      [400, "Cerere invalidă (validare, JSON greșit, document neacceptat)"],
      [401, "Autentificare necesară sau cheie API invalidă/revocată"],
      [403, "Fără drepturi (rol insuficient) sau operație disponibilă doar din aplicație"],
      [404, "Resursa nu există în organizația ta (sau linkul de semnare nu este valid)"],
      [409, "Stare incompatibilă (ex. plic deja trimis, nu e rândul semnatarului, PDF nesigilat încă)"],
      [429, "Prea multe cereri (vezi Retry-After / retryAfter)"],
      [502, "Furnizorul de mesaje a eșuat (otp_delivery_failed)"],
      [503, "Funcție neconfigurată pe server"],
    ] as const
  ).map(([code, description]) => [`E${code}`, { description, content: json(ref("Error")) }]),
);
errorResponses.E402 = {
  description: "Limita planului atinsă sau funcție neinclusă în plan",
  content: json(ref("PlanLimitError")),
};

export async function GET() {
  const base = appUrl();
  const spec = {
    openapi: "3.1.0",
    info: {
      title: "DeAcord API",
      version: "1.0.0",
      description: [
        "API-ul DeAcord pentru semnătură electronică: plicuri, șabloane, trimitere în masă, webhook-uri și verificare.",
        "",
        "**Autentificare**: `Authorization: Bearer deacord_live_…` sau `deacord_test_…` (plicuri de test: nefacturate, filigran TEST). Cheile se creează din Setări → API (plan Pro) și se afișează o singură dată. Aceleași rute acceptă și cookie-ul de sesiune al aplicației.",
        "",
        "**Erori**: `{ error, code }` cu mesaj în română. 402 = limită de plan: `{ code: \"plan_limit\", upgrade: true, limit }`.",
        "",
        "**Convenții**: date ISO 8601 (UTC); coordonatele câmpurilor în procente (0–100) din pagină, originea stânga-sus, pagini de la 1; telefoane E.164. Luna de consum începe pe 1, ora României.",
        "",
        `**Webhook-uri**: ${WEBHOOK_EVENTS.join(", ")} (+ \`ping\`). Antet \`X-DeAcord-Signature: t=<unix>,v1=<hex HMAC-SHA256(secret, "<t>.<corp>")>\`. Reîncercări după 1, 5, 30, 120, 720 minute (maximum 6 încercări).`,
        "",
        "Semnătură electronică simplă și avansată (OTP), conform eIDAS (Reg. UE 910/2014) și Legii 214/2024; documentul final poartă sigiliu PAdES. Nu oferim semnătură calificată (QES).",
      ].join("\n"),
      contact: { name: "DeAcord", url: base },
    },
    servers: [{ url: base }],
    tags: [
      { name: ENV, description: "Documente + semnatari + câmpuri" },
      { name: T, description: "Șabloane reutilizabile cu roluri" },
      { name: BULK, description: "Un șablon → un plic per rând de CSV (Pro)" },
      { name: SIGN, description: "Fluxul semnatarului; autorizat prin tokenul din link" },
      { name: VERIFY, description: "Verificarea documentelor sigilate" },
      { name: ACCOUNT, description: "Contul curent și administrarea webhook-urilor" },
      { name: OPS, description: "Pentru operatorul instanței" },
    ],
    components: {
      securitySchemes: {
        ApiKey: { type: "http", scheme: "bearer", description: "deacord_live_… sau deacord_test_…" },
        SessionCookie: { type: "apiKey", in: "cookie", name: "deacord_session", description: "Sesiunea din aplicația web" },
        CronSecret: { type: "http", scheme: "bearer", description: "Valoarea CRON_SECRET" },
      },
      schemas,
      responses: errorResponses,
    },
    security: [{ ApiKey: [] }, { SessionCookie: [] }],
    paths,
    webhooks: {
      deacordEvent: {
        post: {
          summary: "Eveniment trimis la URL-ul webhook-ului",
          description: "Antete: X-DeAcord-Event, X-DeAcord-Delivery, X-DeAcord-Signature.",
          requestBody: { required: true, content: json(ref("WebhookPayload")) },
          responses: { "200": { description: "Orice 2xx confirmă livrarea" } },
        },
      },
    },
  };
  return Response.json(spec, { headers: { "Cache-Control": "public, max-age=300" } });
}
