"use client";

import Link from "next/link";
import { useState } from "react";
import { Button, CodeBlock, Message, QuotaBar, Skeleton, Tabs } from "@/components/ui";
import { formatNumber, formatRon, plural } from "@/lib/client/format";
import { ApiKeysSection } from "./api-keys";
import { UpgradeState } from "./shared";
import { useResource } from "./use-resource";
import { WebhooksSection } from "./webhooks";

type Usage = {
  apiSendsThisMonth: number;
  apiOverage: number;
  limits: { apiSendsIncluded: number };
};

function quickStart(base: string) {
  return `export DEACORD_KEY="deacord_test_…"   # cheia ta

curl -s ${base}/api/v1/envelopes \\
  -H "Authorization: Bearer $DEACORD_KEY" \\
  -F files=@contract.pdf \\
  -F 'data={
    "title": "Contract prestări servicii 128",
    "signers": [{ "name": "Ana Popescu", "email": "ana@client.ro" }],
    "send": true
  }'`;
}

const VERIFY_NODE = `import crypto from "node:crypto";

// rawBody = corpul exact primit (string), header = req.headers["x-deacord-signature"]
export function verifyDeAcord(rawBody, header, secret) {
  const parts = Object.fromEntries(header.split(",").map((p) => p.split("=")));
  const expected = crypto
    .createHmac("sha256", secret)
    .update(\`\${parts.t}.\${rawBody}\`)
    .digest("hex");
  const fresh = Math.abs(Date.now() / 1000 - Number(parts.t)) < 300;
  return (
    fresh &&
    expected.length === parts.v1?.length &&
    crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(parts.v1))
  );
}`;

const VERIFY_PY = `import hashlib, hmac, time

def verify_deacord(raw_body: bytes, header: str, secret: str) -> bool:
    parts = dict(p.split("=", 1) for p in header.split(","))
    signed = f"{parts['t']}.".encode() + raw_body
    expected = hmac.new(secret.encode(), signed, hashlib.sha256).hexdigest()
    fresh = abs(time.time() - int(parts["t"])) < 300
    return fresh and hmac.compare_digest(expected, parts.get("v1", ""))`;

const VERIFY_PHP = `<?php
function verify_deacord(string $rawBody, string $header, string $secret): bool {
    parse_str(str_replace(',', '&', $header), $parts);
    $expected = hash_hmac('sha256', $parts['t'] . '.' . $rawBody, $secret);
    $fresh = abs(time() - (int) $parts['t']) < 300;
    return $fresh && hash_equals($expected, $parts['v1'] ?? '');
}`;

function UsageCard({ overageRon }: { overageRon: number }) {
  const me = useResource<{ usage: Usage }>("/api/account/me");
  const u = me.data?.usage;
  return (
    <section className="card p-4" aria-label="Consum API">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-md font-semibold">Trimiteri API luna aceasta</h2>
        {u && (
          <span className="num text-sm">
            <span className="font-semibold">{formatNumber(u.apiSendsThisMonth)}</span>
            <span className="text-muted"> / {formatNumber(u.limits.apiSendsIncluded)} incluse</span>
          </span>
        )}
      </div>
      {u ? (
        <>
          <QuotaBar value={u.apiSendsThisMonth} max={Math.max(1, u.limits.apiSendsIncluded)} valueLabel="" warnAt={0.9} className="mt-2.5" />
          <p className="mt-2 text-xs text-muted text-pretty">
            {u.apiOverage > 0 ? (
              <span className="text-warn">
                {plural(u.apiOverage, "trimitere", "trimiteri")} peste cele incluse · {formatRon(u.apiOverage * overageRon)} facturați separat ({formatRon(overageRon, { decimals: 2 })} / trimitere, fără TVA).
              </span>
            ) : (
              <>
                Peste cele incluse: {formatRon(overageRon, { decimals: 2 })} / trimitere, fără TVA. Cheile de test nu se numără.
              </>
            )}
          </p>
        </>
      ) : (
        <div className="mt-3 flex flex-col gap-2">
          <Skeleton height={4} rounded="full" />
          <Skeleton height={11} width="70%" />
        </div>
      )}
    </section>
  );
}

function DocsLinks() {
  return (
    <section className="card p-4">
      <h2 className="text-md font-semibold">Documentație</h2>
      <ul className="mt-2.5 flex flex-col gap-1.5 text-sm">
        <li>
          <Link href="/docs/api" className="link">
            Ghidul API
          </Link>
          <span className="text-muted"> · autentificare, plicuri, șabloane, erori</span>
        </li>
        <li>
          <a href="/api/v1/openapi.json" className="link" target="_blank" rel="noreferrer">
            Specificația OpenAPI 3.1
          </a>
          <span className="text-muted"> · pentru clienți generați automat</span>
        </li>
      </ul>
    </section>
  );
}

function SignatureCard() {
  const [lang, setLang] = useState("node");
  const code = lang === "node" ? VERIFY_NODE : lang === "python" ? VERIFY_PY : VERIFY_PHP;
  return (
    <section className="card min-w-0" aria-labelledby="sig-title">
      <header className="px-4 pt-3.5">
        <h2 id="sig-title" className="text-md font-semibold">
          Verifică semnătura livrărilor
        </h2>
        <p className="mt-1 text-sm text-muted text-pretty">
          Fiecare livrare are antetul <code>X-DeAcord-Signature: t=&lt;unix&gt;,v1=&lt;hex&gt;</code>, unde <code>v1</code> este
          HMAC-SHA256 cu secretul webhook-ului peste <code>t + &quot;.&quot; + corp</code>. Respinge livrările mai vechi de 5 minute și
          folosește <code>id</code> din corp pentru idempotență.
        </p>
      </header>
      <div className="px-4 pb-4 pt-2">
        <Tabs
          label="Limbaj"
          value={lang}
          onValueChange={setLang}
          items={[
            { value: "node", label: "Node.js" },
            { value: "python", label: "Python" },
            { value: "php", label: "PHP" },
          ]}
        />
        <CodeBlock className="mt-3" code={code} language={lang === "node" ? "javascript" : lang} />
      </div>
    </section>
  );
}

/** /app/settings/api */
export function ApiView({
  baseUrl,
  canManage,
  apiEnabled,
  webhooksEnabled,
  overageRon,
  includedSends,
}: {
  baseUrl: string;
  canManage: boolean;
  apiEnabled: boolean;
  webhooksEnabled: boolean;
  overageRon: number;
  includedSends: number;
}) {
  if (!apiEnabled) {
    return (
      <div className="flex flex-col gap-6">
        <UpgradeState
          title="Trimite documente la semnat din aplicațiile tale"
          description="ERP-ul, CRM-ul sau un agent AI creează plicuri prin API și află pe loc, prin webhook, când documentul a fost semnat."
          points={[
            "Chei API live și de test (test = fără consum, cu filigran)",
            `${plural(includedSends || 50, "trimitere API inclusă", "trimiteri API incluse")} pe lună, apoi ${formatRon(overageRon, { decimals: 2 })} / trimitere`,
            "Webhook-uri semnate HMAC pentru fiecare schimbare de status",
            "Trimitere din șabloane și trimitere în masă prin API",
          ]}
          canManage={canManage}
        />
        <DocsLinks />
      </div>
    );
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px] xl:grid-cols-[minmax(0,1fr)_320px]">
      <div className="flex min-w-0 flex-col gap-6">
        {!canManage && (
          <Message tone="info" title="Cheile și webhook-urile le administrează proprietarul sau un administrator">
            Ca membru poți folosi API-ul cu o cheie primită de la ei. Documentația și exemplele de mai jos sunt pentru tine.
          </Message>
        )}
        {canManage && <ApiKeysSection />}

        <section className="flex min-w-0 flex-col gap-3" aria-labelledby="qs-title">
          <div>
            <h2 id="qs-title" className="text-md font-semibold">
              Primul apel
            </h2>
            <p className="mt-0.5 text-sm text-muted">Trimite un PDF la semnat; răspunsul conține linkul de semnare al fiecărui semnatar.</p>
          </div>
          <CodeBlock code={quickStart(baseUrl)} language="bash" />
        </section>

        {canManage &&
          (webhooksEnabled ? (
            <WebhooksSection />
          ) : (
            <Message tone="info" title="Webhook-urile nu sunt incluse în planul tău">
              <Button size="sm" href="/app/settings/billing" className="mt-2">
                Vezi planurile
              </Button>
            </Message>
          ))}
        <SignatureCard />
      </div>
      <aside className="flex min-w-0 flex-col gap-6">
        <UsageCard overageRon={overageRon} />
        <DocsLinks />
        <section className="card p-4 text-sm">
          <h2 className="text-md font-semibold">Bine de știut</h2>
          <ul className="mt-2.5 flex flex-col gap-2 text-muted">
            <li>Antet: <code>Authorization: Bearer deacord_…</code></li>
            <li>Erorile au forma <code>{"{ error, code }"}</code>, cu mesaj în română.</li>
            <li>
              <code>402</code> = limită de plan; <code>429</code> = prea multe cereri, vezi <code>Retry-After</code>.
            </li>
            <li>Telefoanele în format E.164 (<code>+40722123456</code>).</li>
          </ul>
        </section>
      </aside>
    </div>
  );
}
