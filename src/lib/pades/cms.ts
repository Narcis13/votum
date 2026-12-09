/**
 * CMS SignedData (RFC 5652) pentru PAdES baseline B-B (ETSI EN 319 142-1).
 *
 * Construim structura manual (cu primitivele ASN.1 din node-forge) pentru că
 * semnatarii generici nu pun atributul ESS signing-certificate-v2, obligatoriu
 * pentru PAdES. Conform PAdES, atributul signing-time NU apare în CMS: ora
 * semnării stă în cheia /M a dicționarului de semnătură din PDF.
 */
import forge from "node-forge";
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
};

const seq = (v: forge.asn1.Asn1[]) =>
  asn1.create(asn1.Class.UNIVERSAL, asn1.Type.SEQUENCE, true, v);
const set = (v: forge.asn1.Asn1[]) =>
  asn1.create(asn1.Class.UNIVERSAL, asn1.Type.SET, true, v);
const oid = (o: string) =>
  asn1.create(asn1.Class.UNIVERSAL, asn1.Type.OID, false, asn1.oidToDer(o).getBytes());
const int = (n: number) =>
  asn1.create(asn1.Class.UNIVERSAL, asn1.Type.INTEGER, false, asn1.integerToDer(n).getBytes());
const octets = (bytes: string) =>
  asn1.create(asn1.Class.UNIVERSAL, asn1.Type.OCTETSTRING, false, bytes);
const nul = () => asn1.create(asn1.Class.UNIVERSAL, asn1.Type.NULL, false, "");
const ctx = (tag: number, v: forge.asn1.Asn1[]) =>
  asn1.create(asn1.Class.CONTEXT_SPECIFIC, tag, true, v);
const der = (node: forge.asn1.Asn1) => asn1.toDer(node).getBytes();
const algId = (o: string) => seq([oid(o), nul()]);
const attribute = (type: string, value: forge.asn1.Asn1) => seq([oid(type), set([value])]);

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
  const essCertIdV2 = seq([
    octets(certHash),
    seq([seq([ctx(4, [issuer])]), serial]), // IssuerSerial { GeneralNames, serial }
  ]);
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

export async function buildCadesDetached(params: {
  content: Buffer;
  chain: forge.pki.Certificate[];
  signDigest: SignDigest;
}) {
  const [leaf] = params.chain;
  const contentDigest = forge.md.sha256
    .create()
    .update(params.content.toString("binary"))
    .digest()
    .getBytes();

  const attrs = derSortedSet([
    attribute(OID.contentType, oid(OID.data)),
    attribute(OID.messageDigest, octets(contentDigest)),
    attribute(OID.signingCertificateV2, signingCertificateV2(leaf)),
  ]);

  // Semnătura se calculează peste atribute encodate ca SET (tag 0x31),
  // dar în SignerInfo apar ca [0] IMPLICIT.
  const signature = await params.signDigest(der(set(attrs)));
  const { serial, issuer } = issuerAndSerial(leaf);

  const signerInfo = seq([
    int(1),
    seq([issuer, serial]),
    algId(OID.sha256),
    ctx(0, attrs),
    algId(OID.rsaEncryption),
    octets(signature),
  ]);

  const signedData = seq([
    int(1),
    set([algId(OID.sha256)]),
    seq([oid(OID.data)]),
    ctx(0, params.chain.map((c) => forge.pki.certificateToAsn1(c))),
    set([signerInfo]),
  ]);

  return Buffer.from(der(seq([oid(OID.signedData), ctx(0, [signedData])])), "binary");
}

/** Adaptor pentru @signpdf: primește PDF-ul fără /Contents și întoarce CMS. */
export class VotumSealSigner extends Signer {
  constructor(private identity: SealIdentity) {
    super();
  }

  async sign(pdfBuffer: Buffer): Promise<Buffer> {
    const key = this.identity.key;
    return buildCadesDetached({
      content: pdfBuffer,
      chain: this.identity.chain,
      signDigest: (signedAttrsDer) => {
        const md = forge.md.sha256.create().update(signedAttrsDer);
        return key.sign(md); // RSASSA-PKCS1-v1_5 / SHA-256
      },
    });
  }
}
