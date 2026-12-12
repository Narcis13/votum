/**
 * Importat PRIMUL în fiecare fișier de test din tests/signing: fiecare fișier
 * primește propriul DEACORD_DATA_DIR temporar (DB, fișiere, PKI de test).
 */
import fs from "fs";
import os from "os";
import path from "path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "deacord-test-"));
process.env.DEACORD_DATA_DIR = dir;
process.env.DEACORD_DISABLE_CRON = "1";
process.env.DEACORD_SEED_DEMO = "0";
process.env.NEXT_PUBLIC_APP_URL = "https://app.deacord.test";
delete process.env.SMTP_URL;
delete process.env.TWILIO_ACCOUNT_SID;
delete process.env.SMS_GATEWAY_URL;
delete process.env.DEACORD_TSA_URL;
delete process.env.DEACORD_SEAL_P12_PATH;
const g = globalThis as Record<string, unknown>;
delete g.__deacordDb;
delete g.__deacordSqlite;
delete g.__deacordSeal;

export const TEST_DATA_DIR = dir;
