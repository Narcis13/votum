import { appUrl } from "../paths";

function esc(s: string) {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export type EmailContent = {
  /** Titlul din corpul emailului. */
  heading: string;
  /** Paragrafe de text simplu (sunt escapate). */
  paragraphs: string[];
  cta?: { label: string; url: string };
  /** Rânduri „etichetă: valoare” afișate într-un tabel discret. */
  facts?: Array<[string, string]>;
  /** Notă mică de subsol (ex. „Dacă nu ai cerut asta, ignoră mesajul.”). */
  note?: string;
};

/**
 * Șablon de email tranzacțional DeAcord: HTML cu tabele și stiluri inline
 * (compatibil cu clienții de email), plus varianta text.
 */
export function renderEmail(c: EmailContent): { html: string; text: string } {
  const facts = c.facts?.length
    ? `<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;margin:20px 0;border-top:1px solid #262c36;">${c.facts
        .map(
          ([k, v]) =>
            `<tr><td style="padding:8px 0;border-bottom:1px solid #262c36;color:#8b95a7;font-size:12px;width:38%;">${esc(k)}</td><td style="padding:8px 0;border-bottom:1px solid #262c36;color:#e8ebf0;font-size:13px;">${esc(v)}</td></tr>`,
        )
        .join("")}</table>`
    : "";
  const cta = c.cta
    ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:24px 0 8px;"><tr><td style="background:#4f8cff;border-radius:6px;"><a href="${esc(c.cta.url)}" style="display:inline-block;padding:12px 22px;color:#06101f;font-size:14px;font-weight:700;text-decoration:none;">${esc(c.cta.label)}</a></td></tr></table><p style="margin:8px 0 0;color:#5d6675;font-size:11px;line-height:1.5;word-break:break-all;">Sau deschide: ${esc(c.cta.url)}</p>`
    : "";
  const html = `<!doctype html><html lang="ro"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="dark"><title>${esc(c.heading)}</title></head><body style="margin:0;background:#0e1014;font-family:Inter,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;"><table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;background:#0e1014;"><tr><td align="center" style="padding:32px 16px;"><table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;max-width:520px;"><tr><td style="padding:0 0 18px;color:#e8ebf0;font-size:17px;font-weight:800;letter-spacing:-0.02em;"><span style="color:#4f8cff;">●</span> deacord</td></tr><tr><td style="background:#161a21;border:1px solid #262c36;border-radius:8px;padding:28px;"><h1 style="margin:0 0 14px;color:#e8ebf0;font-size:20px;line-height:1.25;font-weight:800;letter-spacing:-0.02em;">${esc(c.heading)}</h1>${c.paragraphs
    .map(
      (p) =>
        `<p style="margin:0 0 12px;color:#c5cbd6;font-size:14px;line-height:1.6;">${esc(p)}</p>`,
    )
    .join("")}${facts}${cta}${
    c.note
      ? `<p style="margin:20px 0 0;color:#8b95a7;font-size:12px;line-height:1.5;">${esc(c.note)}</p>`
      : ""
  }</td></tr><tr><td style="padding:16px 4px 0;color:#5d6675;font-size:11px;line-height:1.5;">Trimis prin DeAcord · semnătură electronică conform eIDAS și Legii 214/2024 · <a href="${appUrl()}" style="color:#8b95a7;">deacord.eu</a></td></tr></table></td></tr></table></body></html>`;

  const text = [
    c.heading,
    "",
    ...c.paragraphs,
    ...(c.facts?.length ? ["", ...c.facts.map(([k, v]) => `${k}: ${v}`)] : []),
    ...(c.cta ? ["", `${c.cta.label}: ${c.cta.url}`] : []),
    ...(c.note ? ["", c.note] : []),
    "",
    "— DeAcord · deacord.eu",
  ].join("\n");
  return { html, text };
}
