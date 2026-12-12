#!/usr/bin/env node
/**
 * Verificator offline DeAcord în linia de comandă (Node ≥ 22.18, rulează TS nativ).
 *
 *   node scripts/deacord-verify.ts document-semnat.pdf --trust deacord-root.pem [--original original.pdf] [--json]
 *   npm run verify -- document-semnat.pdf --trust deacord-root.pem
 *
 * Fără --trust se folosește ancora PKI de dezvoltare: $DEACORD_DATA_DIR/keys/dev-root-ca.pem
 * (implicit ./data/keys/dev-root-ca.pem).
 * Exit code: 0 = valid, 1 = invalid / nesemnat, 2 = intact dar ancoră necunoscută.
 * Nu face niciun apel de rețea.
 */
import fs from "node:fs";
import path from "node:path";
import { verifyPdf } from "../src/lib/verify/verify-pdf.ts";

const args = process.argv.slice(2);
const flag = (name: string) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const file = args.find((a, i) => !a.startsWith("--") && !(args[i - 1]?.startsWith("--") && args[i - 1] !== "--json"));
const trust =
  flag("--trust") ?? path.join(process.env.DEACORD_DATA_DIR || "data", "keys", "dev-root-ca.pem");

if (!file) {
  console.error(
    "Utilizare: node scripts/deacord-verify.ts <document-semnat.pdf> --trust <deacord-root.pem> [--original <original.pdf>] [--json]",
  );
  process.exit(64);
}

const report = await verifyPdf(new Uint8Array(fs.readFileSync(file)), {
  trustAnchorsPem: fs.existsSync(trust) ? [fs.readFileSync(trust, "utf8")] : [],
  originalPdf: flag("--original") ? new Uint8Array(fs.readFileSync(flag("--original")!)) : undefined,
});

if (args.includes("--json")) {
  console.log(JSON.stringify(report, null, 2));
} else {
  const mark = (ok: boolean) => (ok ? "\u001b[32m✓\u001b[0m" : "\u001b[31m✕\u001b[0m");
  console.log(`\n${report.verdict.toUpperCase()} — ${report.summary}`);
  console.log(`SHA-256: ${report.fileSha256}`);
  if (!fs.existsSync(trust)) console.log(`(ancora de încredere ${trust} nu există)`);
  console.log("");
  for (const sig of report.signatures) {
    console.log(`Sigiliu: ${sig.signerSubject}`);
    console.log(`  emitent: ${sig.issuerSubject} · ${sig.subFilter} · ${sig.signingTime ?? "fără oră"}`);
    for (const c of Object.values(sig.checks)) {
      console.log(`  ${mark(c.ok)} ${c.label}${c.detail ? ` — ${c.detail}` : ""}`);
    }
    if (sig.timestamp) {
      const c = sig.timestamp.check;
      console.log(`  ${mark(c.ok)} ${c.label}${c.detail ? ` — ${c.detail}` : ""}`);
    }
  }
  if (report.evidence) {
    const e = report.evidence;
    console.log(`\nDovezi: „${e.data.title}” (${e.data.envelopeId}) · ${e.data.signatureLevel === "advanced" ? "semnătură avansată (OTP)" : "semnătură simplă"}${e.data.testMode ? " · TEST" : ""}`);
    for (const c of Object.values(e.checks)) {
      if (c) console.log(`  ${mark(c.ok)} ${c.label}${c.detail ? ` — ${c.detail}` : ""}`);
    }
    console.log("  Documente:");
    for (const d of e.data.documents) {
      console.log(`    ${d.index + 1}. ${d.fileName} · ${d.pages} p. · SHA-256 ${d.sha256}`);
    }
    console.log("  Semnatari:");
    for (const s of e.data.signers.filter((x) => x.role === "signer")) {
      const contact = [s.email, s.phone].filter(Boolean).join(", ");
      console.log(
        `    • ${s.name}${contact ? ` <${contact}>` : ""} · ${s.signedAt ?? "nesemnat"}${s.ip ? ` · IP ${s.ip}` : ""}${s.otp ? ` · OTP ${s.otp.channel} ${s.otp.destination}` : ""}`,
      );
    }
  } else {
    console.log("\nDovezi DeAcord: lipsă (fișierul deacord-evidence.json nu este încorporat)");
  }
  console.log("");
}

process.exit(report.verdict === "valid" ? 0 : report.verdict === "valid_untrusted" ? 2 : 1);
