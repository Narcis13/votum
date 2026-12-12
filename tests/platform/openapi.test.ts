import fs from "node:fs";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { setupDataDir } from "./helpers";

/*
 * Specificația OpenAPI trebuie să corespundă rutelor reale:
 *  - fiecare cale + metodă din spec există ca src/app/<cale>/route.ts cu handler-ul exportat;
 *  - fiecare rută publică (v1, sign, cron, webhook-uri, me) apare în spec cu toate metodele;
 *  - toate $ref-urile se rezolvă, operationId-urile sunt unice, parametrii de cale sunt declarați.
 */

const ROOT = path.resolve(__dirname, "../..");
const APP = path.join(ROOT, "src/app");
const METHODS = ["get", "post", "put", "patch", "delete"] as const;

type Spec = {
  openapi: string;
  paths: Record<string, Record<string, { operationId: string; parameters?: Array<{ name: string; in: string }> }>>;
  components: Record<string, Record<string, unknown>>;
  webhooks?: unknown;
};

let spec: Spec;

beforeAll(async () => {
  setupDataDir("openapi");
  const { GET } = await import("@/app/api/v1/openapi.json/route");
  const res = await GET();
  expect(res.status).toBe(200);
  spec = JSON.parse(await res.text());
});

/** Metodele exportate de un fișier route.ts. */
function exportedMethods(file: string) {
  const src = fs.readFileSync(file, "utf8");
  const out = new Set<string>();
  for (const m of src.matchAll(/export\s+(?:const|async\s+function|function)\s+(GET|POST|PUT|PATCH|DELETE)\b/g)) {
    out.add(m[1].toLowerCase());
  }
  return out;
}

function routeFileFor(specPath: string) {
  const rel = specPath.replace(/\{([^}]+)\}/g, "[$1]");
  return path.join(APP, rel, "route.ts");
}

function walk(dir: string, acc: string[] = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, acc);
    else if (entry.name === "route.ts") acc.push(full);
  }
  return acc;
}

/** Rutele care trebuie documentate public. */
const DOCUMENTED_ROOTS = ["api/v1", "api/sign", "api/cron", "api/account/webhooks", "api/account/me"];
const EXCLUDED = new Set(["/api/v1/openapi.json"]);

function specPathFor(file: string) {
  const rel = path.relative(APP, path.dirname(file)).split(path.sep).join("/");
  return "/" + rel.replace(/\[([^\]]+)\]/g, "{$1}");
}

describe("OpenAPI", () => {
  it("este un document OpenAPI 3.1 serializabil", () => {
    expect(spec.openapi).toBe("3.1.0");
    expect(() => JSON.parse(JSON.stringify(spec))).not.toThrow();
    expect(JSON.stringify(spec)).not.toContain("x-deacord-shape");
    expect(Object.keys(spec.paths).length).toBeGreaterThan(40);
  });

  it("fiecare cale și metodă din spec există ca rută", () => {
    const missing: string[] = [];
    for (const [p, ops] of Object.entries(spec.paths)) {
      const file = routeFileFor(p);
      if (!fs.existsSync(file)) {
        missing.push(`${p} (lipsește ${path.relative(ROOT, file)})`);
        continue;
      }
      const methods = exportedMethods(file);
      for (const m of Object.keys(ops)) {
        if (!methods.has(m)) missing.push(`${m.toUpperCase()} ${p}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it("fiecare rută publică este documentată cu toate metodele", () => {
    const files = DOCUMENTED_ROOTS.flatMap((r) => {
      const dir = path.join(APP, r);
      return fs.existsSync(dir) ? walk(dir) : [];
    });
    expect(files.length).toBeGreaterThan(30);
    const undocumented: string[] = [];
    for (const file of files) {
      const p = specPathFor(file);
      if (EXCLUDED.has(p)) continue;
      for (const m of exportedMethods(file)) {
        if (!spec.paths[p]?.[m]) undocumented.push(`${m.toUpperCase()} ${p}`);
      }
    }
    expect(undocumented).toEqual([]);
  });

  it("parametrii de cale sunt declarați și operationId-urile sunt unice", () => {
    const ids = new Set<string>();
    const problems: string[] = [];
    for (const [p, ops] of Object.entries(spec.paths)) {
      const names = [...p.matchAll(/\{([^}]+)\}/g)].map((m) => m[1]).sort();
      for (const [m, op] of Object.entries(ops)) {
        if (!(METHODS as readonly string[]).includes(m)) continue;
        if (ids.has(op.operationId)) problems.push(`operationId duplicat: ${op.operationId}`);
        ids.add(op.operationId);
        const declared = (op.parameters ?? []).filter((x) => x.in === "path").map((x) => x.name).sort();
        if (JSON.stringify(declared) !== JSON.stringify(names)) problems.push(`${m.toUpperCase()} ${p}: ${declared} ≠ ${names}`);
      }
    }
    expect(problems).toEqual([]);
  });

  it("toate $ref-urile se rezolvă", () => {
    const refs = new Set<string>();
    const visit = (v: unknown) => {
      if (Array.isArray(v)) v.forEach(visit);
      else if (v && typeof v === "object") {
        for (const [k, x] of Object.entries(v)) {
          if (k === "$ref" && typeof x === "string") refs.add(x);
          else visit(x);
        }
      }
    };
    visit(spec);
    const broken = [...refs].filter((r) => {
      const [, , section, name] = r.split("/");
      return !spec.components[section]?.[name];
    });
    expect(broken).toEqual([]);
    expect(refs.size).toBeGreaterThan(20);
  });

  it("documentează payload-ul webhook-urilor pentru toate evenimentele emise", async () => {
    const { WEBHOOK_EVENTS } = await import("@/lib/webhooks");
    const payload = spec.components.schemas.WebhookPayload as { properties: { type: { enum: string[] } } };
    for (const e of WEBHOOK_EVENTS) expect(payload.properties.type.enum).toContain(e);
    // fiecare eveniment declarat este chiar emis de modulul de plicuri
    const libDir = path.join(ROOT, "src/lib/envelopes");
    const src = fs.readdirSync(libDir).map((f) => fs.readFileSync(path.join(libDir, f), "utf8")).join("\n");
    for (const e of WEBHOOK_EVENTS) expect(src).toContain(`"${e}"`);
  });
});

describe("OpenAPI ↔ serializatoare", () => {
  /** Cheile de nivel 1 ale obiectului trebuie să fie exact proprietățile schemei. */
  function sameKeys(schemaName: string, value: Record<string, unknown>, optional: string[] = []) {
    const schema = spec.components.schemas[schemaName] as { properties: Record<string, unknown> };
    const documented = Object.keys(schema.properties).filter((k) => !optional.includes(k)).sort();
    const actual = Object.keys(value).filter((k) => !optional.includes(k)).sort();
    expect({ schema: schemaName, keys: actual }).toEqual({ schema: schemaName, keys: documented });
  }

  it("plicul, lista, sesiunea de semnare și payload-ul webhook au formele documentate", async () => {
    const { makeUser, makePdf } = await import("./helpers");
    const env = await import("@/lib/envelopes");
    const { ctx } = await makeUser({ plan: "pro", planStatus: "active", seats: 3 });
    const created = await env.createEnvelope(ctx, {
      title: "Contract OpenAPI",
      documents: [{ fileName: "c.pdf", buffer: await makePdf(1) }],
      signers: [{ name: "Ana Pop", channel: "link" }],
      fields: [{ documentIndex: 0, signerIndex: 0, type: "signature", page: 1, x: 10, y: 80, width: 30, height: 8 }],
      send: true,
    });
    const detail = env.getEnvelopeDetail(ctx, created.envelopeId);
    sameKeys("Envelope", detail);
    sameKeys("Signer", detail.signers[0]);
    sameKeys("Field", detail.fields[0]);
    sameKeys("EnvelopeDocument", detail.documents[0]);
    sameKeys("AuditEvent", detail.audit[0]);

    const list = env.listEnvelopes(ctx, {});
    sameKeys("EnvelopeList", list);
    sameKeys("EnvelopeSummary", list.data[0]);
    sameKeys("EnvelopeStats", env.envelopeStats(ctx));

    const token = detail.signers[0].signUrl!.split("/sign/")[1];
    sameKeys("SigningSession", env.getSigningSession(token));

    const row = (await import("@/lib/envelopes/queries")).getOrgEnvelope(ctx.org.id, created.envelopeId);
    sameKeys("WebhookEnvelopeData", env.webhookPayload(row));
  });
});
