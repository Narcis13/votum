/**
 * Cheia și certificatul sigiliului electronic al platformei.
 *
 * Producție: setezi VOTUM_SEAL_P12_PATH (+ VOTUM_SEAL_P12_PASSWORD) cu un
 * certificat de sigiliu emis de un QTSP (certSIGN, DigiSign, Trans Sped,
 * AlfaTrust etc.). Pentru sigiliu *calificat*, cheia trebuie să stea într-un
 * QSCD (HSM / remote signing prin CSC API): atunci înlocuiești `signDigest`
 * cu un apel către HSM, restul fluxului rămâne identic.
 *
 * Dezvoltare: la primul start se generează o mini-PKI locală
 * (Root CA + certificat de sigiliu) în data/keys/. Root-ul e ancora de
 * încredere pentru verificatorul offline.
 */
import fs from "fs";
import path from "path";
import { generateKeyPairSync, randomBytes } from "crypto";
import forge from "node-forge";

const KEY_DIR = path.join(process.cwd(), "data", "keys");

export type SealIdentity = {
  key: forge.pki.rsa.PrivateKey;
  /** Certificatul semnatarului primul, apoi intermediarii (fără root). */
  chain: forge.pki.Certificate[];
  /** Ancore de încredere publicate pentru verificare offline (PEM). */
  trustAnchorsPem: string[];
  mode: "p12" | "dev";
};

let cached: SealIdentity | null = null;

export function getSealIdentity(): SealIdentity {
  if (cached) return cached;
  cached = process.env.VOTUM_SEAL_P12_PATH ? loadP12() : loadOrCreateDevPki();
  return cached;
}

function loadP12(): SealIdentity {
  const der = fs.readFileSync(process.env.VOTUM_SEAL_P12_PATH!);
  const p12 = forge.pkcs12.pkcs12FromAsn1(
    forge.asn1.fromDer(der.toString("binary")),
    process.env.VOTUM_SEAL_P12_PASSWORD ?? "",
  );
  const keyBag =
    p12.getBags({ bagType: forge.pki.oids.pkcs8ShroudedKeyBag })[
      forge.pki.oids.pkcs8ShroudedKeyBag
    ]?.[0] ?? p12.getBags({ bagType: forge.pki.oids.keyBag })[forge.pki.oids.keyBag]?.[0];
  const certs = (
    p12.getBags({ bagType: forge.pki.oids.certBag })[forge.pki.oids.certBag] ?? []
  )
    .map((b) => b.cert)
    .filter((c): c is forge.pki.Certificate => Boolean(c));
  if (!keyBag?.key || !certs.length) {
    throw new Error("VOTUM_SEAL_P12_PATH nu conține cheie + certificat");
  }
  const key = keyBag.key as forge.pki.rsa.PrivateKey;
  const leaf = certs.find(
    (c) => (c.publicKey as forge.pki.rsa.PublicKey).n.equals(key.n),
  );
  if (!leaf) throw new Error("Niciun certificat din P12 nu corespunde cheii");
  const isSelfSigned = (c: forge.pki.Certificate) =>
    c.subject.hash === c.issuer.hash;
  const intermediates = certs.filter((c) => c !== leaf && !isSelfSigned(c));
  const anchorsFromEnv = process.env.VOTUM_TRUST_ANCHORS_PATH
    ? [fs.readFileSync(process.env.VOTUM_TRUST_ANCHORS_PATH, "utf8")]
    : certs.filter(isSelfSigned).map((c) => forge.pki.certificateToPem(c));
  return {
    key,
    chain: [leaf, ...intermediates],
    trustAnchorsPem: anchorsFromEnv,
    mode: "p12",
  };
}

function newRsaKeyPair() {
  // Node crypto e de ~100x mai rapid decât keygen-ul JS din forge.
  const { privateKey, publicKey } = generateKeyPairSync("rsa", {
    modulusLength: 3072,
    publicKeyEncoding: { type: "spki", format: "pem" },
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
  });
  return {
    privateKey: forge.pki.privateKeyFromPem(privateKey),
    publicKey: forge.pki.publicKeyFromPem(publicKey),
  };
}

function positiveSerial() {
  // Prefix 01 => INTEGER pozitiv, fără ambiguitate de semn.
  return "01" + randomBytes(15).toString("hex");
}

function loadOrCreateDevPki(): SealIdentity {
  const rootPath = path.join(KEY_DIR, "dev-root-ca.pem");
  const sealCertPath = path.join(KEY_DIR, "dev-seal.pem");
  const sealKeyPath = path.join(KEY_DIR, "dev-seal.key.pem");

  if (
    fs.existsSync(rootPath) &&
    fs.existsSync(sealCertPath) &&
    fs.existsSync(sealKeyPath)
  ) {
    const rootPem = fs.readFileSync(rootPath, "utf8");
    return {
      key: forge.pki.privateKeyFromPem(fs.readFileSync(sealKeyPath, "utf8")),
      chain: [forge.pki.certificateFromPem(fs.readFileSync(sealCertPath, "utf8"))],
      trustAnchorsPem: [rootPem],
      mode: "dev",
    };
  }

  fs.mkdirSync(KEY_DIR, { recursive: true, mode: 0o700 });
  const now = new Date();
  const years = (n: number) =>
    new Date(Date.UTC(now.getUTCFullYear() + n, now.getUTCMonth(), now.getUTCDate()));

  const rootKeys = newRsaKeyPair();
  const root = forge.pki.createCertificate();
  root.publicKey = rootKeys.publicKey;
  root.serialNumber = positiveSerial();
  root.validity.notBefore = now;
  root.validity.notAfter = years(20);
  const rootSubject = [
    { name: "commonName", value: "Votum DEV Root CA" },
    { name: "organizationName", value: "Votum (development, untrusted)" },
    { name: "countryName", value: "RO" },
  ];
  root.setSubject(rootSubject);
  root.setIssuer(rootSubject);
  root.setExtensions([
    { name: "basicConstraints", cA: true, critical: true },
    { name: "keyUsage", keyCertSign: true, cRLSign: true, critical: true },
    { name: "subjectKeyIdentifier" },
  ]);
  root.sign(rootKeys.privateKey, forge.md.sha256.create());

  const sealKeys = newRsaKeyPair();
  const seal = forge.pki.createCertificate();
  seal.publicKey = sealKeys.publicKey;
  seal.serialNumber = positiveSerial();
  seal.validity.notBefore = now;
  seal.validity.notAfter = years(3);
  seal.setSubject([
    { name: "commonName", value: "Votum Electronic Seal (DEV)" },
    { name: "organizationName", value: "Votum (development, untrusted)" },
    { name: "countryName", value: "RO" },
  ]);
  seal.setIssuer(rootSubject);
  seal.setExtensions([
    { name: "basicConstraints", cA: false, critical: true },
    { name: "keyUsage", digitalSignature: true, nonRepudiation: true, critical: true },
    { name: "subjectKeyIdentifier" },
    {
      name: "authorityKeyIdentifier",
      keyIdentifier: root.generateSubjectKeyIdentifier().getBytes(),
    },
  ]);
  seal.sign(rootKeys.privateKey, forge.md.sha256.create());

  const rootPem = forge.pki.certificateToPem(root);
  fs.writeFileSync(rootPath, rootPem);
  fs.writeFileSync(sealCertPath, forge.pki.certificateToPem(seal));
  fs.writeFileSync(sealKeyPath, forge.pki.privateKeyToPem(sealKeys.privateKey), {
    mode: 0o600,
  });
  // Cheia root-ului nu e păstrată: nu mai poate emite alte certificate.

  return {
    key: sealKeys.privateKey,
    chain: [seal],
    trustAnchorsPem: [rootPem],
    mode: "dev",
  };
}
