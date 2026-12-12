/**
 * CMS SignedData (RFC 5652) pentru PAdES baseline B-B / B-T (ETSI EN 319 142-1).
 *
 * Construim structura manual (cu primitivele ASN.1 din node-forge) pentru că
 * semnatarii generici nu pun atributul ESS signing-certificate-v2, obligatoriu
 * pentru PAdES. Conform PAdES, atributul signing-time NU apare în CMS: ora
 * semnării stă în cheia /M a dicționarului de semnătură din PDF.
 *
 * Opțional (DEACORD_TSA_URL), adăugăm o marcă temporală RFC 3161 peste
 * valoarea semnăturii, ca atribut nesemnat signature-time-stamp (PAdES B-T).
 */
import forge from "node-forge";
import { randomBytes } from "crypto";
import { Signer } from "@signpdf/utils";
import type { SealIdentity } from "./keystore";

const { asn1 } = forge;
const OID = {
  signedData: "1.2.840.113549.1.7.2",
  data: "1.2.840.113549.1.7.1",
  sha256: "2.16.840.1.101.3.4.2.1",
  rsaEncryption: "1.2.840.113549.1.1.1",
  contentType: "1.2.840.113549.1.9.3",
  messageDigest: "1.2.840.113549.1.9.4",
  signingCertificateV2: "1.2.840.113549.1.9.16.2.47",
  signatureTimeStampToken: "1.2.840.113549.1.9.16.2.14",
};

const seq = (v: forge.asn1.Asn1[]) => asn1.create(asn1.Class.UNIVERSAL, asn1.Type.SEQUENCE, true, v);
const set = (v: forge.asn1.Asn1[]) => asn1.create(asn1.Class.UNIVERSAL, asn1.Type.SET, true, v);
const oid = (o: string) =>
  asn1.create(asn1.Class.UNIVERSAL, asn1.Type.OID, false, asn1.oidToDer(o).getBytes());
const int = (n: number) =>
  asn1.create(asn1.Class.UNIVERSAL, asn1.Type.INTEGER, false, asn1.integerToDer(n).getBytes());
const octets = (bytes: string) => asn1.create(asn1.Class.UNIVERSAL, asn1.Type.OCTETSTRING, false, bytes);
const nul = () => asn1.create(asn1.Class.UNIVERSAL, asn1.Type.NULL, false, "");
const ctx = (tag: number, v: forge.asn1.Asn1[]) => asn1.create(asn1.Class.CONTEXT_SPECIFIC, tag, true, v);
const der = (node: forge.asn1.Asn1) => asn1.toDer(node).getBytes();
const algId = (o: string) => seq([oid(o), nul()]);
const attribute = (type: string, value: forge.asn1.Asn1) => seq([oid(type), set([value])]);

/** TLV DER brut (string binar) — pentru a încorpora octeți exacți (ex. tokenul TSA). */
function tlv(tag: number, content: string) {
  const len = content.length;
  let header: string;
  if (len < 0x80) header = String.fromCharCode(len);
  else {
    let hex = len.toString(16);
    if (hex.length % 2) hex = "0" + hex;
    const bytes = forge.util.hexToBytes(hex);
    header = String.fromCharCode(0x80 | bytes.length) + bytes;
  }
  return String.fromCharCode(tag) + header + content;
}

/** Lungimea totală (header + conținut) a TLV-ului care începe la `offset`. */
function tlvSpan(bin: string, offset: number) {
  const first = bin.charCodeAt(offset + 1);
  if (first < 0x80) return { header: 2, length: first };
  const n = first & 0x7f;
  let length = 0;
  for (let i = 0; i < n; i++) length = length * 256 + bin.charCodeAt(offset + 2 + i);
  return { header: 2 + n, length };
}

/** issuer + serialNumber exact ca în certificat (fără re-encodare). */
function issuerAndSerial(cert: forge.pki.Certificate) {
  const tbs = forge.pki.certificateToAsn1(cert).value[0] as forge.asn1.Asn1;
  const fields = tbs.value as forge.asn1.Asn1[];
  const offset = fields[0].tagClass === asn1.Class.CONTEXT_SPECIFIC ? 1 : 0;
  return { serial: fields[offset], issuer: fields[offset + 2] };
}

function signingCertificateV2(cert: forge.pki.Certificate) {
  const certDer = der(forge.pki.certificateToAsn1(cert));
  const certHash = forge.md.sha256.create().update(certDer).digest().getBytes();
  const { serial, issuer } = issuerAndSerial(cert);
  // ESSCertIDv2: hashAlgorithm lipsește => implicit SHA-256 (RFC 5035).
  const essCertIdV2 = seq([octets(certHash), seq([seq([ctx(4, [issuer])]), serial])]);
  return seq([seq([essCertIdV2])]);
}

/** DER cere ca elementele unui SET OF să fie sortate după encodare. */
function derSortedSet(items: forge.asn1.Asn1[]) {
  return items
    .map((node) => ({ node, bytes: der(node) }))
    .sort((a, b) => (a.bytes < b.bytes ? -1 : a.bytes > b.bytes ? 1 : 0))
    .map((x) => x.node);
}

export type SignDigest = (signedAttrsDer: string) => Promise<string> | string;

/**
 * Cere o marcă temporală RFC 3161 pentru `data` (valoarea semnăturii).
 * Întoarce TimeStampToken (ContentInfo) ca DER brut (string binar).
 */
export async function requestTimestamp(data: string, tsaUrl: string): Promise<string> {
  const imprint = forge.md.sha256.create().update(data).digest().getBytes();
  const nonceHex = "01" + randomBytes(8).toString("hex");
  const req = seq([
    int(1),
    seq([algId(OID.sha256), octets(imprint)]),
    asn1.create(asn1.Class.UNIVERSAL, asn1.Type.INTEGER, false, forge.util.hexToBytes(nonceHex)),
    asn1.create(asn1.Class.UNIVERSAL, asn1.Type.BOOLEAN, false, String.fromCharCode(0xff)), // certReq
  ]);
  const headers: Record<string, string> = { "Content-Type": "application/timestamp-query" };
  if (process.env.DEACORD_TSA_AUTHORIZATION) headers.Authorization = process.env.DEACORD_TSA_AUTHORIZATION;
  const res = await fetch(tsaUrl, {
    method: "POST",
    headers,
    body: new Uint8Array(Buffer.from(der(req), "binary")),
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`TSA HTTP ${res.status}`);
  const bin = Buffer.from(await res.arrayBuffer()).toString("binary");
  // TimeStampResp ::= SEQUENCE { status PKIStatusInfo, timeStampToken ContentInfo OPTIONAL }
  const outer = tlvSpan(bin, 0);
  const statusStart = outer.header;
  const status = tlvSpan(bin, statusStart);
  const statusNode = asn1.fromDer(bin.slice(statusStart, statusStart + status.header + status.length));
  const statusValue = (statusNode.value as forge.asn1.Asn1[])[0].value as string;
  const code = statusValue.length ? statusValue.charCodeAt(statusValue.length - 1) : -1;
  if (code !== 0 && code !== 1) throw new Error(`TSA a refuzat cererea (status ${code})`);
  const tokenStart = statusStart + status.header + status.length;
  if (tokenStart >= outer.header + outer.length) throw new Error("TSA nu a întors niciun token");
  const token = tlvSpan(bin, tokenStart);
  return bin.slice(tokenStart, tokenStart + token.header + token.length);
}

export async function buildCadesDetached(params: {
  content: Buffer;
  chain: forge.pki.Certificate[];
  signDigest: SignDigest;
  /** Dacă e setat, se adaugă marcă temporală RFC 3161 (PAdES B-T). */
  tsaUrl?: string | null;
  onTimestamp?: (info: { ok: boolean; error?: string }) => void;
}) {
  const [leaf] = params.chain;
  const contentDigest = forge.md.sha256.create().update(params.content.toString("binary")).digest().getBytes();

  const attrs = derSortedSet([
    attribute(OID.contentType, oid(OID.data)),
    attribute(OID.messageDigest, octets(contentDigest)),
    attribute(OID.signingCertificateV2, signingCertificateV2(leaf)),
  ]);

  // Semnătura se calculează peste atribute encodate ca SET (tag 0x31),
  // dar în SignerInfo apar ca [0] IMPLICIT.
  const signature = await params.signDigest(der(set(attrs)));
  const { serial, issuer } = issuerAndSerial(leaf);

  let unsignedAttrs = "";
  if (params.tsaUrl) {
    try {
      const token = await requestTimestamp(signature, params.tsaUrl);
      const attr = tlv(0x30, der(oid(OID.signatureTimeStampToken)) + tlv(0x31, token));
      unsignedAttrs = tlv(0xa1, attr); // [1] IMPLICIT SET OF Attribute
      params.onTimestamp?.({ ok: true });
    } catch (e) {
      const error = e instanceof Error ? e.message : String(e);
      console.error("[pades] marca temporală a eșuat, sigiliu fără timestamp:", error);
      params.onTimestamp?.({ ok: false, error });
    }
  }

  const signerInfo = tlv(
    0x30,
    der(int(1)) +
      der(seq([issuer, serial])) +
      der(algId(OID.sha256)) +
      der(ctx(0, attrs)) +
      der(algId(OID.rsaEncryption)) +
      der(octets(signature)) +
      unsignedAttrs,
  );

  const signedData = tlv(
    0x30,
    der(int(1)) +
      der(set([algId(OID.sha256)])) +
      der(seq([oid(OID.data)])) +
      der(ctx(0, params.chain.map((c) => forge.pki.certificateToAsn1(c)))) +
      tlv(0x31, signerInfo),
  );

  return Buffer.from(tlv(0x30, der(oid(OID.signedData)) + tlv(0xa0, signedData)), "binary");
}

/** Adaptor pentru @signpdf: primește PDF-ul fără /Contents și întoarce CMS. */
export class DeacordSealSigner extends Signer {
  timestamp: { ok: boolean; error?: string } | null = null;

  constructor(
    private identity: SealIdentity,
    private tsaUrl: string | null = process.env.DEACORD_TSA_URL || null,
  ) {
    super();
  }

  async sign(pdfBuffer: Buffer): Promise<Buffer> {
    const key = this.identity.key;
    return buildCadesDetached({
      content: pdfBuffer,
      chain: this.identity.chain,
      tsaUrl: this.tsaUrl,
      onTimestamp: (info) => {
        this.timestamp = info;
      },
      signDigest: (signedAttrsDer) => {
        const md = forge.md.sha256.create().update(signedAttrsDer);
        return key.sign(md); // RSASSA-PKCS1-v1_5 / SHA-256
      },
    });
  }
}
