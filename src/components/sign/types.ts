/**
 * Forma răspunsului GET /api/sign/:token (sursa: src/lib/envelopes/signing.ts,
 * `getSigningSession`). Copie de tip pentru client — fără importuri de server.
 */

export type SigningState = "ready" | "waiting" | "signed" | "cc" | "completed" | "declined" | "voided" | "expired";

export type FieldType = "signature" | "initials" | "date" | "name" | "text" | "checkbox" | "stamp" | "attachment";

export type SignField = {
  id: string;
  documentId: string;
  type: FieldType;
  page: number;
  /** Procente 0–100, origine stânga-sus. */
  x: number;
  y: number;
  width: number;
  height: number;
  required: boolean;
  label: string | null;
  /** Pentru anexe: numele fișierului încărcat. */
  value: string | null;
};

export type SignDocument = {
  id: string;
  fileName: string;
  pageCount: number;
  orderIndex: number;
  url: string;
};

export type SignSession = {
  state: SigningState;
  envelope: {
    id: string;
    title: string;
    message: string | null;
    status: string;
    signatureLevel: "simple" | "advanced";
    signingOrder: "parallel" | "sequential";
    testMode: boolean;
    expiresAt: string | null;
    completedAt: string | null;
    voidReason: string | null;
    redirectUrl: string | null;
    sender: { name: string; email: string; organization: string | null };
  };
  documents: SignDocument[];
  signer: {
    id: string;
    name: string;
    email: string | null;
    phone: string | null;
    role: string;
    status: string;
    channel: string;
    viewedAt: string | null;
    signedAt: string | null;
    declineReason: string | null;
    isMyTurn: boolean;
    canSign: boolean;
    otp: {
      required: boolean;
      verified: boolean;
      channel: "sms" | "whatsapp" | "email" | null;
      destination: string | null;
    };
  };
  fields: SignField[];
  attachments: Array<{ id: string; fieldId: string | null; fileName: string; sizeBytes: number }>;
  signers: Array<{ name: string; status: string; orderIndex: number; isYou: boolean; signedAt: string | null }>;
  consentText: string;
  downloadUrl: string | null;
};

/** O semnătură (sau inițiale) adoptată: imagine PNG transparentă + cum a fost creată. */
export type Adopted = {
  method: "drawn" | "typed" | "uploaded";
  dataUrl: string;
  /** Lățime / înălțime (px) — pentru raportul de aspect în previzualizare. */
  width: number;
  height: number;
  /** Numele tastat (pentru semnătură) sau textul inițialelor. */
  text: string;
};

/** Valori introduse de semnatar, per câmp. */
export type FieldValue = string | boolean | null;

export type SignResult = {
  signed: boolean;
  envelopeStatus: string;
  completed: boolean;
  redirectUrl: string | null;
  downloadUrl: string | null;
};
