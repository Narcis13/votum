/**
 * Mesajele către semnatari și expeditor (email / SMS / WhatsApp), în română.
 * Toate trec prin sendMessage (care le înregistrează în outbox-ul `messages`).
 */
import { renderEmail, sendMessage, type Channel, type MessageKind } from "../notify";
import { appUrl } from "../paths";
import { formatDateRo } from "../pdf/format";
import { signUrl } from "./queries";
import type { EnvelopeRow, SignerRow } from "./types";

export const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;

type Sender = { name: string; email: string; organization: string };

function short(title: string, max = 60) {
  return title.length > max ? `${title.slice(0, max - 1)}…` : title;
}

function testPrefix(env: EnvelopeRow) {
  return env.testMode ? "[TEST] " : "";
}

function senderLabel(sender: Sender) {
  return sender.organization && sender.organization !== sender.name
    ? `${sender.name} (${sender.organization})`
    : sender.name;
}

/** Canalul efectiv pentru un mesaj către semnatar (link → email dacă are, altfel nimic). */
function deliveryChannel(signer: SignerRow): { channel: Channel; to: string } | null {
  if (signer.channel === "email" && signer.email) return { channel: "email", to: signer.email };
  if ((signer.channel === "sms" || signer.channel === "whatsapp") && signer.phone) {
    return { channel: signer.channel, to: signer.phone };
  }
  return null;
}

async function send(
  env: EnvelopeRow,
  signerId: string | null,
  kind: MessageKind,
  target: { channel: Channel; to: string },
  email: { subject: string; content: Parameters<typeof renderEmail>[0]; attachments?: Array<{ filename: string; content: Buffer; contentType?: string }> },
  sms: string,
) {
  if (target.channel === "email") {
    const { html, text } = renderEmail(email.content);
    return sendMessage({
      orgId: env.orgId,
      envelopeId: env.id,
      signerId,
      channel: "email",
      kind,
      to: target.to,
      subject: testPrefix(env) + email.subject,
      html,
      text,
      attachments: email.attachments,
    });
  }
  return sendMessage({
    orgId: env.orgId,
    envelopeId: env.id,
    signerId,
    channel: target.channel,
    kind,
    to: target.to,
    text: testPrefix(env) + sms,
  });
}

/** Invitație sau reamintire. Întoarce null pentru canalul „link” (nu se trimite nimic). */
export async function sendInvitation(
  env: EnvelopeRow,
  signer: SignerRow,
  sender: Sender,
  opts: { kind: "invite" | "reminder"; documentsCount: number },
) {
  const target = deliveryChannel(signer);
  if (!target) return null;
  const url = signUrl(signer.token);
  const docs = opts.documentsCount === 1 ? "un document" : `${opts.documentsCount} documente`;
  const reminder = opts.kind === "reminder";
  const otpNote =
    env.signatureLevel === "advanced"
      ? signer.otpChannel === "email"
        ? "La semnare vei primi pe email un cod de confirmare de unică folosință."
        : `La semnare vei primi prin ${signer.otpChannel === "whatsapp" ? "WhatsApp" : "SMS"} un cod de confirmare de unică folosință.`
      : null;
  const facts: Array<[string, string]> = [
    ["Document", env.title],
    ["Expeditor", [sender.name, sender.email].filter(Boolean).join(" · ")],
  ];
  if (env.expiresAt) facts.push(["Termen", `până la ${formatDateRo(env.expiresAt)}`]);

  const subject = reminder
    ? `Reamintire: „${env.title}” așteaptă semnătura ta`
    : `${sender.name} te invită să semnezi „${env.title}”`;
  const paragraphs = [
    reminder
      ? `${senderLabel(sender)} așteaptă încă semnătura ta pe ${docs}: „${env.title}”.`
      : `${senderLabel(sender)} ți-a trimis ${docs} spre semnare electronică: „${env.title}”.`,
    ...(env.message ? [`Mesaj de la ${sender.name}: „${env.message}”`] : []),
    "Semnarea durează un minut și nu ai nevoie de cont. Poți semna de pe telefon sau de pe calculator.",
    ...(otpNote ? [otpNote] : []),
  ];
  const sms = reminder
    ? `Reamintire: „${short(env.title)}” de la ${sender.name} așteaptă semnătura ta: ${url} — DeAcord`
    : `${sender.name} ți-a trimis „${short(env.title)}” spre semnare. Semnează aici: ${url} — DeAcord`;

  return send(
    env,
    signer.id,
    opts.kind,
    target,
    {
      subject,
      content: {
        heading: reminder ? "Documentul așteaptă semnătura ta" : `Ai de semnat: ${env.title}`,
        paragraphs,
        cta: { label: "Deschide și semnează", url },
        facts,
        note: "Linkul este personal: oricine îl are poate semna în numele tău, așa că nu îl redirecționa. Dacă nu te așteptai la acest mesaj, îl poți ignora.",
      },
    },
    sms,
  );
}

export async function sendOtpMessage(
  env: EnvelopeRow,
  signer: SignerRow,
  target: { channel: Channel; to: string },
  code: string,
) {
  return send(
    env,
    signer.id,
    "otp",
    target,
    {
      subject: `${code} este codul tău de confirmare DeAcord`,
      content: {
        heading: `Codul tău de confirmare: ${code}`,
        paragraphs: [
          `Folosește acest cod pentru a confirma semnarea documentului „${env.title}”.`,
          "Codul expiră în 10 minute și poate fi folosit o singură dată.",
        ],
        note: "Nu comunica acest cod nimănui. Echipa DeAcord nu îți va cere niciodată codul.",
      },
    },
    `Codul tău DeAcord: ${code}. Îl folosești pentru a semna „${short(env.title, 40)}”. Expiră în 10 minute. Nu îl comunica nimănui.`,
  );
}

/** Documentul final către expeditor, semnatari și destinatarii în copie. */
export async function sendCompleted(
  env: EnvelopeRow,
  signers: SignerRow[],
  sender: Sender,
  sealed: { bytes: Buffer; fileName: string },
) {
  const attach = sealed.bytes.length <= MAX_ATTACHMENT_BYTES;
  const attachments = attach
    ? [{ filename: sealed.fileName, content: sealed.bytes, contentType: "application/pdf" }]
    : undefined;
  const subject = `Semnat de toți: „${env.title}”`;
  const body = (url: string) => ({
    heading: "Documentul este semnat de toate părțile",
    paragraphs: [
      `Toți semnatarii au semnat „${env.title}”.`,
      attach
        ? "Găsești atașat PDF-ul final, sigilat electronic, împreună cu certificatul de finalizare și jurnalul de audit."
        : "PDF-ul final depășește 10 MB, așa că nu l-am atașat. Îl poți descărca din linkul de mai jos.",
      "Păstrează acest PDF: conține toate dovezile semnării și poate fi verificat oricând, inclusiv fără internet.",
    ],
    cta: { label: "Descarcă documentul final", url },
    facts: [
      ["Document", env.title],
      ["Finalizat", formatDateRo(env.completedAt ?? new Date())],
    ] as Array<[string, string]>,
    note: `Verifică autenticitatea oricând pe ${appUrl()}/verify.`,
  });

  const results = [];
  if (sender.email) {
    results.push(
      await send(
        env,
        null,
        "completed",
        { channel: "email", to: sender.email },
        { subject, content: body(`${appUrl()}/app/envelopes/${env.id}`), attachments },
        "",
      ),
    );
  }
  for (const s of signers) {
    if (s.email && s.email !== sender.email) {
      results.push(
        await send(env, s.id, "completed", { channel: "email", to: s.email }, {
          subject,
          content: body(attach ? signUrl(s.token) : `${appUrl()}/api/sign/${s.token}/download`),
          attachments,
        }, ""),
      );
    } else if (!s.email && s.phone && (s.channel === "sms" || s.channel === "whatsapp")) {
      results.push(
        await send(
          env,
          s.id,
          "completed",
          { channel: s.channel, to: s.phone },
          { subject, content: body("") },
          `„${short(env.title)}” a fost semnat de toate părțile. Descarcă documentul final: ${signUrl(s.token)} — DeAcord`,
        ),
      );
    }
  }
  return results;
}

export async function sendDeclinedToSender(env: EnvelopeRow, signer: SignerRow, sender: Sender, reason: string) {
  if (!sender.email) return null;
  return send(
    env,
    signer.id,
    "declined",
    { channel: "email", to: sender.email },
    {
      subject: `${signer.name} a refuzat să semneze „${env.title}”`,
      content: {
        heading: `${signer.name} a refuzat să semneze`,
        paragraphs: [
          `Plicul „${env.title}” a fost oprit: ${signer.name} a refuzat semnarea, așa că ceilalți semnatari nu mai pot semna.`,
          "Dacă e nevoie, poți duplica plicul, face modificările discutate și îl poți trimite din nou.",
        ],
        facts: [
          ["Semnatar", [signer.name, signer.email ?? signer.phone].filter(Boolean).join(" · ")],
          ["Motiv", reason],
        ],
        cta: { label: "Vezi plicul", url: `${appUrl()}/app/envelopes/${env.id}` },
      },
    },
    "",
  );
}

export async function sendVoided(env: EnvelopeRow, signer: SignerRow, sender: Sender, reason: string) {
  const target = deliveryChannel(signer);
  if (!target) return null;
  return send(
    env,
    signer.id,
    "voided",
    target,
    {
      subject: `„${env.title}” a fost anulat`,
      content: {
        heading: "Cererea de semnare a fost anulată",
        paragraphs: [
          `${senderLabel(sender)} a anulat cererea de semnare pentru „${env.title}”.`,
          "Nu mai este nevoie să faci nimic, iar linkul primit anterior nu mai funcționează.",
        ],
        facts: reason ? [["Motiv", reason]] : undefined,
      },
    },
    `${sender.name} a anulat cererea de semnare pentru „${short(env.title)}”. Nu mai e nevoie să faci nimic. — DeAcord`,
  );
}

export async function sendExpiredToSender(env: EnvelopeRow, sender: Sender, pendingNames: string[]) {
  if (!sender.email) return null;
  return send(
    env,
    null,
    "other",
    { channel: "email", to: sender.email },
    {
      subject: `„${env.title}” a expirat înainte să fie semnat de toți`,
      content: {
        heading: "Termenul de semnare a expirat",
        paragraphs: [
          `Plicul „${env.title}” a expirat. ${pendingNames.length ? `Nu au semnat: ${pendingNames.join(", ")}.` : ""}`.trim(),
          "Poți duplica plicul și îl poți trimite din nou, cu un termen nou.",
        ],
        cta: { label: "Vezi plicul", url: `${appUrl()}/app/envelopes/${env.id}` },
      },
    },
    "",
  );
}
