/**
 * Verificator offline pentru PDF-uri sigilate de Votum.
 *
 * Rulează identic în browser (pagina /verify), în Node (scripts/votum-verify.ts)
 * și pe server (/api/v1/verify). Nu face niciun apel de rețea: are nevoie doar
 * de PDF și de ancora de încredere (certificatul root, PEM).
 *
 * Fișierul e intenționat autonom (fără importuri relative), ca să poată fi
 * rulat direct cu `node` (type stripping) din CLI.
 */
import forge from "node-forge";
import { PDFDocument, PDFDict, PDFArray, PDFName, PDFRawStream, decodePDFRawStream } from "pdf-lib";

export const EVIDENCE_FILE_NAME = "votum-evidence.json";

export type EvidenceAuditEvent = {
  event: string;
  detail: string | null;
  signerId: string | null;
  ip: string | null;
  at: string;
  hash: string;
  prevHash: string | null;
};

export type Evidence = {
  format: "votum-evidence/1";
  envelopeId: string;
  title: string;
  fileName: string;
  documentHash: string;
  sealedAt: string;
  signers: Array<{
    id: string;
    name: string;
    email: string;
    signedAt: string | null;
    method: string | null;
    ip: string | null;
    userAgent: string | null;
    consentText: string | null;
  }>;
  audit: EvidenceAuditEvent[];
};

export type Check = { ok: boolean; label: string; detail?: string };

export type SignatureReport = {
  signerSubject: string;
  issuerSubject: string;
  subFilter: string | null;
  signingTime: string | null;
  checks: {
    integrity: Check;
    signature: Check;
    signingCertificate: Check;
    coversWholeFile: Check;
    trustedChain: Check;
  };
};

export type VerificationReport = {
  verdict: "valid" | "valid_untrusted" | "invalid" | "unsigned";
  summary: string;
  fileSha256: string;
  signatures: SignatureReport[];
  evidence: null | {
    data: Evidence;
    checks: { auditChain: Check; originalDocument?: Check };
  };
};

const OID_MESSAGE_DIGEST = "1.2.840.113549.1.9.4";
const OID_SIGNING_CERT_V2 = "1.2.840.113549.1.9.16.2.47";
const OID_SHA256 = "2.16.840.1.101.3.4.2.1";

// ---------------------------------------------------------------- utilitare

async function sha256Hex(data: Uint8Array | string) {
  const bytes = typeof data === "string" ? new TextEncoder().encode(data) : data;
  const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes as BufferSource);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

const binToHex = (bin: string) => forge.util.bytesToHex(bin);
const asn1 = forge.asn1;
const children = (n: forge.asn1.Asn1) => n.value as forge.asn1.Asn1[];
const oidOf = (n: forge.asn1.Asn1) => asn1.derToOid(n.value as string);

function subjectString(name: forge.pki.Certificate["subject"]) {
  return name.attributes
    .map((a) => `${a.shortName ?? a.name}=${a.value}`)
    .join(", ");
}

/** Data PDF „D:YYYYMMDDHHmmSS+HH'mm'” -> ISO. */
function parsePdfDate(raw: string): string | null {
  const m = raw.match(/D:(\d{4})(\d{2})?(\d{2})?(\d{2})?(\d{2})?(\d{2})?([Z+-])?(\d{2})?'?(\d{2})?/);
  if (!m) return null;
  const [, y, mo = "01", d = "01", h = "00", mi = "00", s = "00", tz, th = "00", tm = "00"] = m;
  const offset = !tz || tz === "Z" ? "Z" : `${tz}${th}:${tm}`;
  const date = new Date(`${y}-${mo}-${d}T${h}:${mi}:${s}${offset}`);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

// ---------------------------------------------------------- semnături PDF

type RawSignature = {
  byteRange: [number, number, number, number];
  cmsBinary: string;
  dict: string;
};

function findSignatures(pdf: Uint8Array): RawSignature[] {
  const text = new TextDecoder("latin1").decode(pdf);
  const out: RawSignature[] = [];
  const re = /\/ByteRange\s*\[\s*(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s*\]/g;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    const br = [m[1], m[2], m[3], m[4]].map(Number) as RawSignature["byteRange"];
    // /Contents <hex> ocupă exact intervalul [br[1], br[2]) din fișier.
    const hex = text.slice(br[1] + 1, br[2] - 1).replace(/[^0-9a-fA-F]/g, "");
    if (!hex) continue;
    // Dicționarul de semnătură: textul din jurul ByteRange până la `>>`.
    const dictStart = text.lastIndexOf("<<", m.index);
    const dictEnd = text.indexOf(">>", Math.max(m.index, br[2]));
    out.push({
      byteRange: br,
      cmsBinary: forge.util.hexToBytes(hex),
      dict: text.slice(dictStart, dictEnd + 2).replace(/\/Contents\s*<[0-9a-fA-F]*>/, ""),
    });
  }
  return out;
}

async function verifySignature(
  pdf: Uint8Array,
  raw: RawSignature,
  caStore: forge.pki.CAStore,
): Promise<SignatureReport> {
  const [a, b, c, d] = raw.byteRange;
  const signed = new Uint8Array(b + d);
  signed.set(pdf.subarray(a, a + b), 0);
  signed.set(pdf.subarray(c, c + d), b);

  const subFilter = raw.dict.match(/\/SubFilter\s*\/([A-Za-z0-9.#]+)/)?.[1] ?? null;
  const mRaw = raw.dict.match(/\/M\s*\((D:[^)]*)\)/)?.[1];
  const signingTime = mRaw ? parsePdfDate(mRaw) : null;

  // Padding-ul cu zerouri de după CMS e ignorat de parseAllBytes:false.
  // (tipurile @types/node-forge sunt mai vechi decât API-ul cu opțiuni)
  const fromDer = asn1.fromDer as unknown as (
    bytes: string,
    opts: { parseAllBytes: boolean },
  ) => forge.asn1.Asn1;
  const contentInfo = fromDer(raw.cmsBinary, { parseAllBytes: false });
  const signedData = children(children(contentInfo)[1])[0];
  const sdParts = children(signedData);
  const certNode = sdParts.find(
    (n) => n.tagClass === asn1.Class.CONTEXT_SPECIFIC && n.type === 0,
  );
  const certs = certNode
    ? children(certNode).map((n) => forge.pki.certificateFromAsn1(n))
    : [];
  const signerInfo = children(sdParts[sdParts.length - 1])[0];
  const siParts = children(signerInfo);
  const signedAttrs = siParts.find(
    (n) => n.tagClass === asn1.Class.CONTEXT_SPECIFIC && n.type === 0,
  );
  const signatureBin = siParts.find(
    (n) => n.tagClass === asn1.Class.UNIVERSAL && n.type === asn1.Type.OCTETSTRING,
  )?.value as string | undefined;

  // Certificatul semnatarului: cel identificat de issuerAndSerialNumber.
  const sid = children(siParts[1]);
  const sidSerial = binToHex(sid[1].value as string).replace(/^0+/, "");
  const leaf =
    certs.find((cert) => cert.serialNumber.replace(/^0+/, "") === sidSerial) ?? certs[0];

  const fail = (label: string, detail?: string): Check => ({ ok: false, label, detail });
  const report: SignatureReport = {
    signerSubject: leaf ? subjectString(leaf.subject) : "necunoscut",
    issuerSubject: leaf ? subjectString(leaf.issuer) : "necunoscut",
    subFilter,
    signingTime,
    checks: {
      integrity: fail("Integritatea conținutului semnat"),
      signature: fail("Semnătura criptografică"),
      signingCertificate: fail("Legătura cu certificatul (ESS signing-certificate-v2)"),
      coversWholeFile: fail("Semnătura acoperă tot fișierul"),
      trustedChain: fail("Lanț de încredere până la ancora Votum"),
    },
  };

  if (!leaf || !signedAttrs || !signatureBin) {
    report.checks.signature.detail = "Structură CMS incompletă";
    return report;
  }

  // 1) messageDigest == SHA-256(intervalele din ByteRange)
  const attrs = children(signedAttrs);
  const attrValue = (type: string) =>
    attrs.find((at) => oidOf(children(at)[0]) === type);
  const mdAttr = attrValue(OID_MESSAGE_DIGEST);
  const declared = mdAttr ? binToHex(children(children(mdAttr)[1])[0].value as string) : "";
  const actual = await sha256Hex(signed);
  report.checks.integrity = {
    ok: declared === actual,
    label: report.checks.integrity.label,
    detail:
      declared === actual
        ? `SHA-256 ${actual}`
        : "Documentul a fost modificat după aplicarea sigiliului",
  };

  // 2) semnătura RSA peste atributele semnate (re-encodate ca SET)
  try {
    const attrsDer = asn1
      .toDer(asn1.create(asn1.Class.UNIVERSAL, asn1.Type.SET, true, attrs))
      .getBytes();
    const md = forge.md.sha256.create().update(attrsDer);
    const ok = (leaf.publicKey as forge.pki.rsa.PublicKey).verify(
      md.digest().getBytes(),
      signatureBin,
    );
    report.checks.signature = { ok, label: report.checks.signature.label, detail: ok ? "RSA / SHA-256" : "Semnătură invalidă" };
  } catch (e) {
    report.checks.signature.detail = e instanceof Error ? e.message : "Eroare la verificare";
  }

  // 3) ESS signing-certificate-v2: hash-ul certificatului e semnat
  const scAttr = attrValue(OID_SIGNING_CERT_V2);
  if (scAttr) {
    const essCertId = children(children(children(children(scAttr)[1])[0])[0])[0];
    const first = children(essCertId)[0];
    let hashAlg = OID_SHA256;
    let certHashNode = first;
    if (first.type === asn1.Type.SEQUENCE) {
      hashAlg = oidOf(children(first)[0]);
      certHashNode = children(essCertId)[1];
    }
    const certDer = asn1.toDer(forge.pki.certificateToAsn1(leaf)).getBytes();
    const ok =
      hashAlg === OID_SHA256 &&
      binToHex(certHashNode.value as string) ===
        forge.md.sha256.create().update(certDer).digest().toHex();
    report.checks.signingCertificate = { ok, label: report.checks.signingCertificate.label };
  } else {
    report.checks.signingCertificate.detail = "Atribut lipsă (nu e PAdES baseline)";
  }

  // 4) nimic adăugat după semnătură (fără actualizări incrementale)
  const end = c + d;
  const trailing = new TextDecoder("latin1").decode(pdf.subarray(end)).trim();
  report.checks.coversWholeFile = {
    ok: a === 0 && trailing.length === 0,
    label: report.checks.coversWholeFile.label,
    detail:
      trailing.length === 0
        ? undefined
        : `${pdf.length - end} octeți adăugați după sigilare`,
  };

  // 5) lanț de certificate până la ancora de încredere
  try {
    const chain = [leaf, ...certs.filter((x) => x !== leaf)];
    forge.pki.verifyCertificateChain(caStore, chain, {
      validityCheckDate: signingTime ? new Date(signingTime) : new Date(),
    });
    report.checks.trustedChain = { ok: true, label: report.checks.trustedChain.label };
  } catch (e) {
    const err = e as { message?: string; error?: string };
    report.checks.trustedChain.detail = err.message ?? err.error ?? "Lanț neverificabil";
  }

  return report;
}

// ------------------------------------------------------- dovezi încorporate

async function extractEvidence(pdf: Uint8Array): Promise<Evidence | null> {
  const doc = await PDFDocument.load(pdf, { updateMetadata: false, ignoreEncryption: true });
  const names = doc.catalog.lookupMaybe(PDFName.of("Names"), PDFDict);
  const embedded = names?.lookupMaybe(PDFName.of("EmbeddedFiles"), PDFDict);
  const list = embedded?.lookupMaybe(PDFName.of("Names"), PDFArray);
  if (!list) return null;
  for (let i = 0; i + 1 < list.size(); i += 2) {
    const spec = list.lookup(i + 1, PDFDict);
    const fileName = spec.lookup(PDFName.of("UF")) ?? spec.lookup(PDFName.of("F"));
    const nameText = fileName && "decodeText" in fileName ? (fileName as unknown as { decodeText(): string }).decodeText() : "";
    if (nameText !== EVIDENCE_FILE_NAME) continue;
    const stream = spec.lookup(PDFName.of("EF"), PDFDict).lookup(PDFName.of("F"));
    if (!(stream instanceof PDFRawStream)) return null;
    const bytes = decodePDFRawStream(stream).decode();
    return JSON.parse(new TextDecoder().decode(bytes)) as Evidence;
  }
  return null;
}

/** Aceeași formulă ca src/lib/crypto.ts#chainHash + src/lib/audit.ts. */
async function verifyAuditChain(audit: EvidenceAuditEvent[]): Promise<Check> {
  const label = "Jurnal de audit înlănțuit (hash chain)";
  let prev: string | null = null;
  for (let i = 0; i < audit.length; i++) {
    const e = audit[i];
    const payload = JSON.stringify({
      event: e.event,
      detail: e.detail,
      signerId: e.signerId,
      ip: e.ip,
      at: e.at,
    });
    const expected = await sha256Hex(`${prev ?? "genesis"}|${payload}`);
    if (e.prevHash !== prev || e.hash !== expected) {
      return { ok: false, label, detail: `Ruptură la evenimentul #${i + 1} (${e.event})` };
    }
    prev = e.hash;
  }
  return { ok: true, label, detail: `${audit.length} evenimente consecutive` };
}

// ------------------------------------------------------------------ API

export async function verifyPdf(
  pdf: Uint8Array,
  opts: { trustAnchorsPem: string[]; originalPdf?: Uint8Array },
): Promise<VerificationReport> {
  const fileSha256 = await sha256Hex(pdf);
  const caStore = forge.pki.createCaStore(
    opts.trustAnchorsPem.flatMap((pem) =>
      pem
        .split(/(?=-----BEGIN CERTIFICATE-----)/)
        .filter((p) => p.includes("BEGIN CERTIFICATE")),
    ),
  );

  const raws = findSignatures(pdf);
  const signatures: SignatureReport[] = [];
  for (const raw of raws) {
    try {
      signatures.push(await verifySignature(pdf, raw, caStore));
    } catch (e) {
      signatures.push({
        signerSubject: "necunoscut",
        issuerSubject: "necunoscut",
        subFilter: null,
        signingTime: null,
        checks: {
          integrity: { ok: false, label: "Integritatea conținutului semnat" },
          signature: { ok: false, label: "Semnătura criptografică", detail: e instanceof Error ? e.message : String(e) },
          signingCertificate: { ok: false, label: "Legătura cu certificatul" },
          coversWholeFile: { ok: false, label: "Semnătura acoperă tot fișierul" },
          trustedChain: { ok: false, label: "Lanț de încredere" },
        },
      });
    }
  }

  let evidence: VerificationReport["evidence"] = null;
  try {
    const data = await extractEvidence(pdf);
    if (data) {
      const checks: NonNullable<VerificationReport["evidence"]>["checks"] = {
        auditChain: await verifyAuditChain(data.audit),
      };
      if (opts.originalPdf) {
        const h = await sha256Hex(opts.originalPdf);
        checks.originalDocument = {
          ok: h === data.documentHash,
          label: "PDF-ul original corespunde celui trimis la semnat",
          detail: h === data.documentHash ? undefined : `SHA-256 ${h} ≠ ${data.documentHash}`,
        };
      }
      evidence = { data, checks };
    }
  } catch {
    evidence = null;
  }

  if (!signatures.length) {
    return {
      verdict: "unsigned",
      summary: "Fișierul nu conține nicio semnătură digitală PDF.",
      fileSha256,
      signatures,
      evidence,
    };
  }

  const cryptoOk = signatures.every(
    (s) =>
      s.checks.integrity.ok &&
      s.checks.signature.ok &&
      s.checks.signingCertificate.ok &&
      s.checks.coversWholeFile.ok,
  );
  const evidenceOk =
    !evidence ||
    (evidence.checks.auditChain.ok && evidence.checks.originalDocument?.ok !== false);
  const trusted = signatures.every((s) => s.checks.trustedChain.ok);

  if (!cryptoOk || !evidenceOk) {
    return {
      verdict: "invalid",
      summary: "Documentul NU este valid: a fost modificat sau sigiliul este corupt.",
      fileSha256,
      signatures,
      evidence,
    };
  }
  return {
    verdict: trusted ? "valid" : "valid_untrusted",
    summary: trusted
      ? "Document intact, sigilat de Votum. Nicio modificare după semnare."
      : "Document intact, dar sigiliul nu provine dintr-o ancoră de încredere cunoscută.",
    fileSha256,
    signatures,
    evidence,
  };
}
