/**
 * Pregătește un DEACORD_DATA_DIR temporar pentru fișierul de test curent.
 * Trebuie apelat ÎNAINTE de importul modulelor din src/lib (paths.ts citește
 * variabila la import) — de aceea testele importă dinamic, după setup().
 */
import fs from "fs";
import os from "os";
import path from "path";

export function setupDataDir(name: string) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `deacord-${name}-`));
  process.env.DEACORD_DATA_DIR = dir;
  process.env.DEACORD_SEED_DEMO = "0";
  const g = globalThis as Record<string, unknown>;
  delete g.__deacordDb;
  delete g.__deacordSqlite;
  return dir;
}

let counter = 0;
export function uniqueEmail(prefix = "user") {
  counter += 1;
  return `${prefix}${counter}.${Date.now()}@exemplu.ro`;
}

/** PDF minimal valid cu `pages` pagini A4. */
export async function makePdf(pages = 1): Promise<Buffer> {
  const { PDFDocument } = await import("pdf-lib");
  const doc = await PDFDocument.create();
  for (let i = 0; i < pages; i++) doc.addPage([595, 842]);
  return Buffer.from(await doc.save());
}

/** Utilizator + organizație + context de sesiune (fără cookie). */
export async function makeUser(
  opts: { plan?: string; planStatus?: string; seats?: number; name?: string; email?: string } = {},
) {
  const auth = await import("@/lib/auth");
  const { getDb, schema } = await import("@/lib/db");
  const { eq } = await import("drizzle-orm");
  const email = opts.email ?? uniqueEmail();
  const { userId, orgId } = auth.createUserWithOrg({
    email,
    name: opts.name ?? "Ion Test",
    password: "parola-sigura-1",
  });
  if (opts.plan || opts.planStatus || opts.seats) {
    getDb()
      .update(schema.organizations)
      .set({
        ...(opts.plan ? { plan: opts.plan } : {}),
        ...(opts.planStatus ? { planStatus: opts.planStatus } : {}),
        ...(opts.seats ? { seats: opts.seats } : {}),
      })
      .where(eq(schema.organizations.id, orgId))
      .run();
  }
  const ctx = auth.contextFor(userId, orgId, { via: "session", testMode: false })!;
  return { userId, orgId, email, ctx };
}

export async function ctxFor(userId: string, orgId: string) {
  const auth = await import("@/lib/auth");
  return auth.contextFor(userId, orgId, { via: "session", testMode: false })!;
}
