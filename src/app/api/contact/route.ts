import { NextResponse } from "next/server";
import { z } from "zod";
import { company } from "@/lib/company";
import { renderEmail, sendMessage } from "@/lib/notify";
import { rateLimit } from "@/lib/rate-limit";

/**
 * Formularul de contact de pe site. Public, fără autentificare.
 * Protecții: validare zod, câmp-capcană (honeypot), limită de rată pe IP.
 */

const SUBJECTS = ["general", "vanzari", "enterprise", "suport", "parteneriat", "juridic"] as const;

const schema = z.object({
  name: z.string().trim().min(2, { error: "Scrie-ți numele." }).max(120, { error: "Numele e prea lung." }),
  email: z.email({ error: "Adresa de email nu pare validă." }).max(200),
  company: z.string().trim().max(160, { error: "Numele firmei e prea lung." }).optional().default(""),
  subject: z.enum(SUBJECTS).optional().default("general"),
  message: z
    .string()
    .trim()
    .min(10, { error: "Mesajul e prea scurt (minimum 10 caractere)." })
    .max(5000, { error: "Mesajul e prea lung (maximum 5.000 de caractere)." }),
  consent: z.literal(true, { error: "Avem nevoie de acordul tău ca să-ți putem răspunde." }),
  /** Honeypot: oamenii nu îl văd și nu îl completează. */
  website: z.string().optional().default(""),
});

export type ContactFieldErrors = Partial<Record<keyof z.input<typeof schema>, string>>;

const SUBJECT_LABEL: Record<(typeof SUBJECTS)[number], string> = {
  general: "Întrebare generală",
  vanzari: "Vânzări",
  enterprise: "Ofertă Enterprise",
  suport: "Suport",
  parteneriat: "Parteneriat",
  juridic: "Juridic / date personale",
};

function clientIp(req: Request) {
  const fwd = req.headers.get("x-forwarded-for");
  return (fwd ? fwd.split(",")[0] : req.headers.get("x-real-ip"))?.trim() || "local";
}

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Cerere invalidă.", code: "bad_request" }, { status: 400 });
  }

  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    const flat = z.flattenError(parsed.error).fieldErrors as Record<string, string[] | undefined>;
    const fields: Record<string, string> = {};
    for (const [k, v] of Object.entries(flat)) if (v?.[0]) fields[k] = v[0];
    return NextResponse.json(
      { error: "Verifică câmpurile marcate.", code: "validation", fields },
      { status: 400 },
    );
  }

  const data = parsed.data;
  // Honeypot completat: răspundem „ok” ca botul să nu insiste, dar nu trimitem nimic.
  if (data.website) return NextResponse.json({ ok: true });

  const ip = clientIp(req);
  // Se numără doar mesajele valide: greșelile de completare nu blochează omul.
  // 5 mesaje / 10 min per IP, plus un plafon global (antetul IP poate fi falsificat).
  const perIp = rateLimit(`contact:ip:${ip}`, 5, 10 * 60_000);
  const global = perIp.ok ? rateLimit("contact:global", 100, 60 * 60_000) : perIp;
  const limit = perIp.ok ? global : perIp;
  if (!limit.ok) {
    return NextResponse.json(
      { error: "Prea multe mesaje într-un timp scurt. Încearcă din nou peste câteva minute.", code: "rate_limited" },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSec) } },
    );
  }


  const to = process.env.CONTACT_EMAIL || company.email;
  const subjectLabel = SUBJECT_LABEL[data.subject];
  const { html, text } = renderEmail({
    heading: `Mesaj nou de pe site: ${subjectLabel}`,
    paragraphs: data.message.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean),
    facts: [
      ["Nume", data.name],
      ["Email", data.email],
      ["Firmă", data.company || "—"],
      ["Subiect", subjectLabel],
      ["Acord prelucrare date", "da"],
    ],
    note: "Trimis din formularul de contact deacord.eu. Răspunde direct la adresa de email a expeditorului.",
  });

  const result = await sendMessage({
    channel: "email",
    kind: "other",
    to,
    subject: `[Contact] ${subjectLabel} · ${data.name}`,
    html,
    text,
  });

  if (result.status === "failed") {
    return NextResponse.json(
      {
        error: `Mesajul nu a putut fi trimis. Scrie-ne direct la ${company.email}.`,
        code: "send_failed",
      },
      { status: 502 },
    );
  }
  return NextResponse.json({ ok: true });
}
