import { API_BASE } from "@/components/marketing/api-snippets";
import { CodeBlock } from "@/components/marketing/code";
import { pageMetadata } from "@/components/marketing/seo";
import { Eyebrow } from "@/components/marketing/ui";
import { REFERENCE, type Endpoint } from "./reference";

export const metadata = pageMetadata({
  path: "/docs/api",
  title: "Referința API",
  description:
    "Referința API-ului REST DeAcord: autentificare, plicuri, șabloane, trimitere în masă, webhooks semnate HMAC, verificare și flux pentru agenți AI.",
});

const METHOD_TONE: Record<string, string> = {
  GET: "text-ok",
  POST: "text-accent",
  PUT: "text-warn",
  PATCH: "text-warn",
  DELETE: "text-danger",
};

function Endpoints({ items, status }: { items: Endpoint[]; status?: boolean }) {
  return (
    <div className="overflow-hidden rounded-lg border border-line">
      <table className="w-full table-fixed border-collapse text-left text-[14px]">
        <thead className="sr-only">
          <tr>
            <th scope="col">{status ? "Status" : "Metodă"}</th>
            <th scope="col">{status ? "Cod" : "Cale"}</th>
            <th scope="col">Descriere</th>
          </tr>
        </thead>
        <tbody>
          {items.map((e) => (
            <tr key={e.method + e.path} className="border-t border-line first:border-t-0 max-md:grid max-md:grid-cols-[64px_minmax(0,1fr)]">
              <td className={`mono w-[76px] whitespace-nowrap py-2.5 pl-4 align-top text-[12px] font-semibold ${status ? "text-muted" : (METHOD_TONE[e.method] ?? "text-muted")} max-md:w-auto`}>
                {e.method}
              </td>
              <td className="mono py-2.5 pr-4 align-top text-[12.5px] text-text md:w-[46%] [overflow-wrap:anywhere]">
                {e.path.split(/(?=[/?&])/).map((part, i) => (
                  <span key={i}>
                    {i > 0 ? <wbr /> : null}
                    {part}
                  </span>
                ))}
              </td>
              <td className="py-2.5 pr-4 align-top text-muted max-md:col-start-2 max-md:pt-0">{e.desc}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function ApiDocsPage() {
  return (
    <>
      <Eyebrow>Referința API</Eyebrow>
      <h1 className="mk-h1 mt-5">API DeAcord</h1>
      <p className="mk-lead mt-6">
        API REST pentru plicuri, șabloane, trimitere în masă, webhooks și verificare. Aplicația web folosește aceleași
        endpoint-uri.
      </p>
      <dl className="mt-8 grid gap-px overflow-hidden rounded-lg border border-line bg-line text-[14px] sm:grid-cols-3">
        {[
          ["Bază", API_BASE],
          ["Specificație", "/api/v1/openapi.json"],
          ["Pentru agenți", "/.well-known/agent.json"],
        ].map(([k, v]) => (
          <div key={k} className="bg-bg p-4">
            <dt className="eyebrow">{k}</dt>
            <dd className="mono mt-1.5 text-[12.5px] text-text [overflow-wrap:anywhere]">
              {v.startsWith("/") ? (
                <a href={v} className="text-accent hover:underline">
                  {v}
                </a>
              ) : (
                v
              )}
            </dd>
          </div>
        ))}
      </dl>

      {REFERENCE.map((s) => (
        <section key={s.id} id={s.id} aria-labelledby={`${s.id}-t`} className="mk-anchor mt-16 border-t border-line pt-10">
          <div className="flex flex-wrap items-center gap-3">
            <h2 id={`${s.id}-t`} className="mk-h3">
              {s.title}
            </h2>
            {s.plan ? <span className="badge badge-accent">{s.plan}</span> : null}
          </div>
          <div className="mk-body mt-4 max-w-[72ch] space-y-3 text-[15px]">
            {s.intro.map((p) => (
              <p key={p}>{p}</p>
            ))}
          </div>
          {s.bullets ? (
            <ul className="mt-4 max-w-[72ch] space-y-2 text-[15px] text-muted">
              {s.bullets.map((b) => (
                <li key={b} className="grid grid-cols-[14px_minmax(0,1fr)] gap-2">
                  <span aria-hidden className="text-faint">
                    –
                  </span>
                  <span>{b}</span>
                </li>
              ))}
            </ul>
          ) : null}
          {s.table ? (
            <div className="mt-6 overflow-x-auto rounded-lg border border-line">
              <table className="w-full text-left text-[14px]">
                <thead>
                  <tr className="text-faint">
                    {s.table.head.map((h) => (
                      <th key={h} scope="col" className="eyebrow px-4 py-2.5 font-semibold">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {s.table.rows.map(([a, b]) => (
                    <tr key={a} className="border-t border-line">
                      <th scope="row" className="whitespace-nowrap px-4 py-2.5 align-top font-medium text-text">
                        {a}
                      </th>
                      <td className="px-4 py-2.5 text-muted">{b}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
          {s.examples ? (
            <div className="mt-6 grid gap-4">
              {s.examples.map((ex) => (
                <CodeBlock key={ex.title} title={ex.title} meta={ex.lang} lang={ex.lang} code={ex.code} />
              ))}
            </div>
          ) : null}
          {s.endpoints ? (
            <div className="mt-6">
              <Endpoints items={s.endpoints} status={s.id === "conventii"} />
            </div>
          ) : null}
          {s.notes?.map((n) => (
            <p key={n} className="mt-4 text-[14px] text-faint">
              {n}
            </p>
          ))}
        </section>
      ))}
    </>
  );
}
