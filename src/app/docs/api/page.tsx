import Link from "next/link";
import { DocsHeader } from "@/components/docs-nav";

export default function ApiDocsPage() {
  return (
    <div className="mx-auto max-w-3xl px-5 py-10 md:px-8">
      <DocsHeader active="/docs/api" />

      <h1 className="font-display text-5xl tracking-tight">API Votum</h1>
      <p className="mt-4 text-lg text-muted">
        Contractul pentru oameni și agenți. Autentificare cu{" "}
        <code className="rounded bg-white px-1.5 py-0.5 text-ink">
          Authorization: Bearer votum_live_…
        </code>
      </p>

      <div className="surface mt-8 space-y-4 rounded-3xl p-6 text-sm leading-relaxed">
        <p>
          OpenAPI:{" "}
          <Link href="/api/v1/openapi.json" className="text-accent underline">
            /api/v1/openapi.json
          </Link>
        </p>
        <p>
          Agent card:{" "}
          <Link href="/.well-known/agent.json" className="text-accent underline">
            /.well-known/agent.json
          </Link>
        </p>
        <p>
          llms.txt:{" "}
          <Link href="/llms.txt" className="text-accent underline">
            /llms.txt
          </Link>
        </p>
        <p>
          Referință markdown: <code>docs/API.md</code>
        </p>
        <p>
          Demo key:{" "}
          <code>votum_live_demo_key_for_agents_000000000001</code>
        </p>
      </div>

      <h2 className="font-display mt-10 text-3xl">Endpoint-uri</h2>
      <div className="mt-4 overflow-hidden rounded-3xl border border-line text-sm">
        <table className="w-full text-left">
          <thead className="bg-white/80 text-muted">
            <tr>
              <th className="px-4 py-3 font-medium">Metodă</th>
              <th className="px-4 py-3 font-medium">Path</th>
              <th className="px-4 py-3 font-medium">Rol</th>
            </tr>
          </thead>
          <tbody className="bg-white/50">
            {[
              ["GET", "/envelopes", "Listează cererile"],
              ["POST", "/envelopes", "Creează + trimite"],
              ["GET", "/envelopes/{id}", "Status + hash-uri"],
              ["GET", "/envelopes/{id}/audit", "Jurnal înlănțuit"],
              ["GET", "/envelopes/{id}/download", "PDF sigilat"],
            ].map(([m, p, r]) => (
              <tr key={p} className="border-t border-line/80">
                <td className="px-4 py-3 font-mono text-xs text-accent">{m}</td>
                <td className="px-4 py-3 font-mono text-xs text-ink">{p}</td>
                <td className="px-4 py-3 text-muted">{r}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h2 className="font-display mt-10 text-3xl">Flux recomandat</h2>
      <ol className="mt-4 list-decimal space-y-2 pl-5 text-muted">
        <li>POST /api/v1/envelopes cu PDF base64 + signers</li>
        <li>Transmite signUrl semnatarului</li>
        <li>Poll GET /api/v1/envelopes/{"{id}"} până la completed</li>
        <li>GET /api/v1/envelopes/{"{id}"}/download</li>
        <li>Opțional: GET …/audit pentru dovezi</li>
      </ol>

      <pre className="surface mt-8 overflow-x-auto rounded-3xl p-5 text-sm text-ink-soft">
{`curl -X POST http://localhost:3000/api/v1/envelopes \\
  -H "Authorization: Bearer votum_live_demo_key_for_agents_000000000001" \\
  -H "Content-Type: application/json" \\
  -d '{
    "title": "NDA",
    "fileName": "nda.pdf",
    "fileBase64": "<base64>",
    "signers": [{"name":"Ana","email":"ana@acme.ro"}],
    "send": true
  }'`}
      </pre>

      <div className="mt-10 flex flex-wrap gap-3">
        <Link
          href="/docs/ghid-semnare"
          className="btn-ghost focus-ring px-5 py-3 text-sm"
        >
          Ghid semnare & verificare
        </Link>
        <Link href="/app" className="btn-primary focus-ring px-5 py-3 text-sm">
          Deschide aplicația
        </Link>
      </div>
    </div>
  );
}
