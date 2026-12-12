/**
 * API-ul public al modulului de plicuri (`@/lib/envelopes`).
 * Funcțiile din zona autentificată primesc `ctx: AuthContext`; cele din
 * sesiunea de semnare primesc tokenul semnatarului. Niciuna nu folosește
 * `cookies()`/`headers()`, deci sunt testabile direct (Vitest).
 */
export type {
  FieldType,
  EnvelopeInput,
  SignerInput,
  FieldInput,
  EnvelopeStatus,
  SignerStatus,
  RequestMeta,
  EnvelopeRow,
  SignerRow,
  DocumentRow,
  FieldRow,
} from "./types";
export { FIELD_TYPES, ENVELOPE_STATUSES, normalizePhone } from "./types";
export { EnvelopeError, PlanLimitError } from "./errors";
export {
  createEnvelope,
  updateEnvelope,
  replaceFields,
  addDocuments,
  removeDocument,
  sendEnvelope,
  voidEnvelope,
  deleteDraft,
  duplicateEnvelope,
  listEnvelopes,
  envelopeStats,
  getEnvelopeDetail,
  getOriginalDocument,
  getSealedPdf,
  getAttachmentFile,
  type DraftPatch,
  type ListQuery,
} from "./lifecycle";
export { addSigner, updateSigner, removeSigner, remindEnvelope, remindSigners, resendSignerLink } from "./recipients";
export {
  getSigningSession,
  markViewed,
  getSignerDocument,
  sendSignerOtp,
  verifySignerOtp,
  signAsSigner,
  uploadSignerAttachment,
  declineAsSigner,
  getSignerSealedPdf,
  consentText,
  type SigningSession,
  type SignPayload,
} from "./signing";
export { finalizeEnvelope, retryPendingSeals } from "./finalize";
export { expireEnvelope } from "./expiry";
export { serializeEnvelopeDetail, webhookPayload, type EnvelopeDetail } from "./serialize";
export { usageSummary, sentThisMonth, apiSendsThisMonth } from "./limits";
export { getOrgEnvelope, signUrl } from "./queries";
