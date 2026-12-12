import { z } from "zod";

/** Eroare de domeniu cu status HTTP și cod stabil (pentru rute). */
export class EnvelopeError extends Error {
  constructor(
    message: string,
    public status = 400,
    public code = "invalid_request",
  ) {
    super(message);
    this.name = "EnvelopeError";
  }
}

/** Depășire de limită / funcție indisponibilă în plan → HTTP 402. */
export class PlanLimitError extends Error {
  status = 402;
  code = "plan_limit" as const;
  upgrade = true as const;
  constructor(
    message: string,
    public limit?: string,
  ) {
    super(message);
    this.name = "PlanLimitError";
  }
}

export const notFound = (what = "Plicul nu există") => new EnvelopeError(what, 404, "not_found");
export const conflict = (message: string, code = "invalid_state") => new EnvelopeError(message, 409, code);
export const invalid = (message: string, code = "invalid_request") => new EnvelopeError(message, 400, code);
export const forbidden = (message: string, code = "forbidden") => new EnvelopeError(message, 403, code);

const FIELD_NAMES: Record<string, string> = {
  title: "titlu",
  message: "mesaj",
  documents: "documente",
  signers: "semnatari",
  fields: "câmpuri",
  name: "nume",
  email: "email",
  phone: "telefon",
  channel: "canal",
  otpChannel: "canal OTP",
  tags: "etichete",
  reminderDays: "zile între remindere",
  expiresInDays: "zile până la expirare",
  redirectUrl: "URL de redirecționare",
  signingOrder: "ordinea semnării",
  signatureLevel: "nivelul semnăturii",
  page: "pagina",
  reason: "motiv",
  code: "cod",
  signature: "semnătura",
  typedName: "numele tastat",
  dataUrl: "imaginea",
};

const roErrors = z.locales.ro().localeError;

/** Validează cu mesaje în română; aruncă EnvelopeError(400) cu primul motiv. */
export function parseInput<T extends z.ZodType>(schema: T, data: unknown): z.output<T> {
  const result = schema.safeParse(data, { error: roErrors });
  if (result.success) return result.data;
  const issue = result.error.issues[0];
  const where = issue.path
    .map((p) => (typeof p === "number" ? `#${p + 1}` : (FIELD_NAMES[String(p)] ?? String(p))))
    .join(" › ");
  throw new EnvelopeError(where ? `${where}: ${issue.message}` : issue.message, 400, "validation_error");
}
