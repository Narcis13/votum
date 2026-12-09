#!/usr/bin/env node
/**
 * Verificator offline în linia de comandă (Node ≥ 22.18, rulează TS nativ).
 *
 *   node scripts/votum-verify.ts sealed.pdf --trust votum-root.pem [--original original.pdf] [--json]
 *
 * Exit code: 0 = valid, 1 = invalid / nesemnat, 2 = intact dar ancoră necunoscută.
 * Nu face niciun apel de rețea.
 */
import fs from "node:fs";
import { verifyPdf } from "../src/lib/verify/verify-pdf.ts";

const args = process.argv.slice(2);
const flag = (name: string) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const file = args.find((a, i) => !a.startsWith("--") && !args[i - 1]?.startsWith("--"));
const trust = flag("--trust") ?? "data/keys/dev-root-ca.pem";

if (!file) {
  console.error("Utilizare: node scripts/votum-verify.ts <sealed.pdf> --trust <root.pem> [--original <orig.pdf>] [--json]");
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
  console.log(`SHA-256: ${report.fileSha256}\n`);
  for (const sig of report.signatures) {
    console.log(`Sigiliu: ${sig.signerSubject}`);
    console.log(`  emitent: ${sig.issuerSubject} · ${sig.subFilter} · ${sig.signingTime ?? "fără oră"}`);
    for (const c of Object.values(sig.checks)) {
      console.log(`  ${mark(c.ok)} ${c.label}${c.detail ? ` — ${c.detail}` : ""}`);
    }
  }
  if (report.evidence) {
    const e = report.evidence;
    console.log(`\nDovezi: ${e.data.title} (${e.data.envelopeId})`);
    for (const c of Object.values(e.checks)) {
      if (c) console.log(`  ${mark(c.ok)} ${c.label}${c.detail ? ` — ${c.detail}` : ""}`);
    }
    for (const s of e.data.signers) {
      console.log(`  • ${s.name} <${s.email}> ${s.signedAt ?? "nesemnat"} ${s.ip ? `IP ${s.ip}` : ""}`);
    }
  }
  console.log("");
}

process.exit(report.verdict === "valid" ? 0 : report.verdict === "valid_untrusted" ? 2 : 1);
