/**
 * Cheia și certificatul sigiliului electronic al platformei DeAcord.
 *
 * Producție: setezi DEACORD_SEAL_P12_PATH (+ DEACORD_SEAL_P12_PASSWORD) cu un
 * certificat de sigiliu emis de un prestator de servicii de încredere (QTSP).
 * Pentru un sigiliu *calificat*, cheia trebuie să stea într-un QSCD (HSM /
 * semnare la distanță prin CSC API): atunci înlocuiești `signDigest` din
 * cms.ts cu un apel către HSM; restul fluxului rămâne identic.
 * DEACORD_TRUST_ANCHORS_PATH (PEM) suprascrie ancorele publicate.
 *
 * Dezvoltare: la primul apel se generează o mini-PKI locală
 * (Root CA + certificat de sigiliu) în KEYS_DIR. Root-ul e ancora de
 * încredere pentru verificatorul offline.
 */
import fs from "fs";
import path from "path";
import { generateKeyPairSync, randomBytes } from "crypto";
import forge from "node-forge";
import { KEYS_DIR } from "../paths";

export type SealIdentity = {
  key: forge.pki.rsa.PrivateKey;
  /** Certificatul sigiliului primul, apoi intermediarii (fără root). */
  chain: forge.pki.Certificate[];
  /** Ancore de încredere publicate pentru verificare offline (PEM). */
  trustAnchorsPem: string[];
  mode: "p12" | "dev";
};

const globalForSeal = globalThis as unknown as { __deacordSeal?: { dir: string; identity: SealIdentity } };

export function getSealIdentity(): SealIdentity {
  const cacheKey = process.env.DEACORD_SEAL_P12_PATH || KEYS_DIR;
  const cached = globalForSeal.__deacordSeal;
  if (cached && cached.dir === cacheKey) return cached.identity;
  const identity = process.env.DEACORD_SEAL_P12_PATH ? loadP12() : loadOrCreateDevPki();
  globalForSeal.__deacordSeal = { dir: cacheKey, identity };
  return identity;
}

function loadP12(): SealIdentity {
  const der = fs.readFileSync(process.env.DEACORD_SEAL_P12_PATH!);
  const p12 = forge.pkcs12.pkcs12FromAsn1(
    forge.asn1.fromDer(der.toString("binary")),
    process.env.DEACORD_SEAL_P12_PASSWORD ?? "",
  );
  const keyBag =
    p12.getBags({ bagType: forge.pki.oids.pkcs8ShroudedKeyBag })[forge.pki.oids.pkcs8ShroudedKeyBag]?.[0] ??
    p12.getBags({ bagType: forge.pki.oids.keyBag })[forge.pki.oids.keyBag]?.[0];
  const certs = (p12.getBags({ bagType: forge.pki.oids.certBag })[forge.pki.oids.certBag] ?? [])
    .map((b) => b.cert)
    .filter((c): c is forge.pki.Certificate => Boolean(c));
  if (!keyBag?.key || !certs.length) {
    throw new Error("DEACORD_SEAL_P12_PATH nu conține cheie + certificat");
  }
  const key = keyBag.key as forge.pki.rsa.PrivateKey;
  const leaf = certs.find((c) => (c.publicKey as forge.pki.rsa.PublicKey).n.equals(key.n));
  if (!leaf) throw new Error("Niciun certificat din P12 nu corespunde cheii");
  const isSelfSigned = (c: forge.pki.Certificate) => c.subject.hash === c.issuer.hash;
  const intermediates = certs.filter((c) => c !== leaf && !isSelfSigned(c));
  const anchors = process.env.DEACORD_TRUST_ANCHORS_PATH
    ? [fs.readFileSync(process.env.DEACORD_TRUST_ANCHORS_PATH, "utf8")]
    : certs.filter(isSelfSigned).map((c) => forge.pki.certificateToPem(c));
  return { key, chain: [leaf, ...intermediates], trustAnchorsPem: anchors, mode: "p12" };
}

function newRsaKeyPair() {
  // Node crypto e de ~100x mai rapid decât generarea de chei din forge.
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

export const DEV_ROOT_FILE = "dev-root-ca.pem";

function loadOrCreateDevPki(): SealIdentity {
  const rootPath = path.join(KEYS_DIR, DEV_ROOT_FILE);
  const sealCertPath = path.join(KEYS_DIR, "dev-seal.pem");
  const sealKeyPath = path.join(KEYS_DIR, "dev-seal.key.pem");
  const anchorsOverride = process.env.DEACORD_TRUST_ANCHORS_PATH
    ? [fs.readFileSync(process.env.DEACORD_TRUST_ANCHORS_PATH, "utf8")]
    : null;

  if (fs.existsSync(rootPath) && fs.existsSync(sealCertPath) && fs.existsSync(sealKeyPath)) {
    const rootPem = fs.readFileSync(rootPath, "utf8");
    return {
      key: forge.pki.privateKeyFromPem(fs.readFileSync(sealKeyPath, "utf8")),
      chain: [forge.pki.certificateFromPem(fs.readFileSync(sealCertPath, "utf8"))],
      trustAnchorsPem: anchorsOverride ?? [rootPem],
      mode: "dev",
    };
  }

  fs.mkdirSync(KEYS_DIR, { recursive: true, mode: 0o700 });
  const now = new Date();
  // Cu un minut în urmă: evită „not yet valid” la ceasuri ușor decalate.
  const notBefore = new Date(now.getTime() - 60_000);
  const years = (n: number) =>
    new Date(Date.UTC(now.getUTCFullYear() + n, now.getUTCMonth(), now.getUTCDate()));

  const rootKeys = newRsaKeyPair();
  const root = forge.pki.createCertificate();
  root.publicKey = rootKeys.publicKey;
  root.serialNumber = positiveSerial();
  root.validity.notBefore = notBefore;
  root.validity.notAfter = years(20);
  const rootSubject = [
    { name: "commonName", value: "DeAcord DEV Root CA" },
    { name: "organizationName", value: "DeAcord (development, untrusted)" },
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
  seal.validity.notBefore = notBefore;
  seal.validity.notAfter = years(3);
  seal.setSubject([
    { name: "commonName", value: "DeAcord Electronic Seal (DEV)" },
    { name: "organizationName", value: "DeAcord (development, untrusted)" },
    { name: "countryName", value: "RO" },
  ]);
  seal.setIssuer(rootSubject);
  seal.setExtensions([
    { name: "basicConstraints", cA: false, critical: true },
    { name: "keyUsage", digitalSignature: true, nonRepudiation: true, critical: true },
    { name: "subjectKeyIdentifier" },
    { name: "authorityKeyIdentifier", keyIdentifier: root.generateSubjectKeyIdentifier().getBytes() },
  ]);
  seal.sign(rootKeys.privateKey, forge.md.sha256.create());

  const rootPem = forge.pki.certificateToPem(root);
  fs.writeFileSync(rootPath, rootPem);
  fs.writeFileSync(sealCertPath, forge.pki.certificateToPem(seal));
  fs.writeFileSync(sealKeyPath, forge.pki.privateKeyToPem(sealKeys.privateKey), { mode: 0o600 });
  // Cheia root-ului nu e păstrată: nu mai poate emite alte certificate.

  return {
    key: sealKeys.privateKey,
    chain: [seal],
    trustAnchorsPem: anchorsOverride ?? [rootPem],
    mode: "dev",
  };
}
