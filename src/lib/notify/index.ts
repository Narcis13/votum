import nodemailer, { type Transporter } from "nodemailer";
import { getDb, schema } from "../db";
import { id } from "../ids";

export type Channel = "email" | "sms" | "whatsapp";
export type MessageKind =
  | "invite"
  | "reminder"
  | "otp"
  | "completed"
  | "declined"
  | "voided"
  | "team_invite"
  | "password_reset"
  | "email_verify"
  | "other";

export type SendMessageInput = {
  orgId?: string | null;
  envelopeId?: string | null;
  signerId?: string | null;
  channel: Channel;
  kind: MessageKind;
  /** Adresă de email sau număr E.164. */
  to: string;
  /** Doar email. */
  subject?: string;
  /** Doar email: corp HTML complet (vezi renderEmail). */
  html?: string;
  /** Text simplu: corpul SMS/WhatsApp, respectiv alternativa text a emailului. */
  text: string;
  attachments?: Array<{ filename: string; content: Buffer; contentType?: string }>;
};

export type SendMessageResult = {
  id: string;
  /** sent = livrat providerului; logged = niciun provider configurat (doar salvat în outbox); failed = eroare. */
  status: "sent" | "logged" | "failed";
  error?: string;
};

let transport: Transporter | null | undefined;

function mailer() {
  if (transport !== undefined) return transport;
  transport = process.env.SMTP_URL ? nodemailer.createTransport(process.env.SMTP_URL) : null;
  return transport;
}

function mailFrom() {
  return process.env.MAIL_FROM || "DeAcord <no-reply@deacord.eu>";
}

async function sendEmail(input: SendMessageInput): Promise<{ provider: string | null }> {
  const t = mailer();
  if (!t) return { provider: null };
  await t.sendMail({
    from: mailFrom(),
    to: input.to,
    subject: input.subject || "DeAcord",
    text: input.text,
    html: input.html,
    attachments: input.attachments,
  });
  return { provider: "smtp" };
}

/**
 * SMS / WhatsApp:
 *  1. Twilio, dacă TWILIO_ACCOUNT_SID + TWILIO_AUTH_TOKEN sunt setate
 *     (TWILIO_SMS_FROM, respectiv TWILIO_WHATSAPP_FROM ca expeditor).
 *  2. Gateway HTTP generic, dacă SMS_GATEWAY_URL e setat: POST JSON
 *     { channel, to, text } cu antet Authorization: Bearer SMS_GATEWAY_TOKEN.
 *  3. Altfel mesajul rămâne doar în outbox (status „logged”).
 */
async function sendPhone(input: SendMessageInput): Promise<{ provider: string | null }> {
  const sid = process.env.TWILIO_ACCOUNT_SID;
  const token = process.env.TWILIO_AUTH_TOKEN;
  const from =
    input.channel === "whatsapp" ? process.env.TWILIO_WHATSAPP_FROM : process.env.TWILIO_SMS_FROM;
  if (sid && token && from) {
    const wa = input.channel === "whatsapp";
    const body = new URLSearchParams({
      To: wa ? `whatsapp:${input.to}` : input.to,
      From: wa ? `whatsapp:${from.replace(/^whatsapp:/, "")}` : from,
      Body: input.text,
    });
    const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
      method: "POST",
      headers: {
        Authorization: `Basic ${Buffer.from(`${sid}:${token}`).toString("base64")}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body,
    });
    if (!res.ok) throw new Error(`Twilio ${res.status}: ${(await res.text()).slice(0, 200)}`);
    return { provider: "twilio" };
  }
  if (process.env.SMS_GATEWAY_URL) {
    const res = await fetch(process.env.SMS_GATEWAY_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(process.env.SMS_GATEWAY_TOKEN
          ? { Authorization: `Bearer ${process.env.SMS_GATEWAY_TOKEN}` }
          : {}),
      },
      body: JSON.stringify({ channel: input.channel, to: input.to, text: input.text }),
    });
    if (!res.ok) throw new Error(`Gateway ${res.status}`);
    return { provider: "gateway" };
  }
  return { provider: null };
}

/** Ce canale au un provider real configurat (pentru UI: avertisment „mod outbox”). */
export function configuredChannels(): Record<Channel, boolean> {
  const twilio = Boolean(process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN);
  const gateway = Boolean(process.env.SMS_GATEWAY_URL);
  return {
    email: Boolean(process.env.SMTP_URL),
    sms: (twilio && Boolean(process.env.TWILIO_SMS_FROM)) || gateway,
    whatsapp: (twilio && Boolean(process.env.TWILIO_WHATSAPP_FROM)) || gateway,
  };
}

/**
 * Trimite un mesaj și îl înregistrează mereu în tabela `messages` (outbox).
 * Nu aruncă niciodată: eșecul de livrare e întors ca status „failed”.
 */
export async function sendMessage(input: SendMessageInput): Promise<SendMessageResult> {
  const messageId = id("msg");
  let status: SendMessageResult["status"] = "logged";
  let provider: string | null = null;
  let error: string | undefined;
  try {
    const res = input.channel === "email" ? await sendEmail(input) : await sendPhone(input);
    provider = res.provider;
    status = provider ? "sent" : "logged";
  } catch (e) {
    status = "failed";
    error = e instanceof Error ? e.message : String(e);
  }
  try {
    getDb()
      .insert(schema.messages)
      .values({
        id: messageId,
        orgId: input.orgId ?? null,
        envelopeId: input.envelopeId ?? null,
        signerId: input.signerId ?? null,
        channel: input.channel,
        kind: input.kind,
        recipient: input.to,
        subject: input.subject ?? null,
        body: input.channel === "email" ? (input.html ?? input.text) : input.text,
        status,
        provider,
        error: error ?? null,
        createdAt: new Date(),
      })
      .run();
  } catch (e) {
    console.error("[notify] nu am putut salva mesajul", e);
  }
  if (status === "failed") console.error(`[notify] ${input.channel} → ${input.to}: ${error}`);
  return { id: messageId, status, error };
}

export { renderEmail } from "./email-template";
