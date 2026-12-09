import Link from "next/link";
import { redirect, notFound } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { getCurrentUser } from "@/lib/auth";
import { getEnvelopeForUser } from "@/lib/envelopes";

export default async function EnvelopeDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const { id } = await params;
  const data = await getEnvelopeForUser(user.id, id);
  if (!data) notFound();

  return (
    <AppShell userName={user.name}>
      <div className="mb-6">
        <Link href="/app" className="text-sm text-muted hover:text-ink">
          ← Documente
        </Link>
        <div className="mt-3 flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="font-display text-4xl tracking-tight">
              {data.envelope.title}
            </h1>
            <p className="mt-2 text-muted">
              {data.envelope.fileName} · status{" "}
              <strong className="text-ink">{data.envelope.status}</strong>
            </p>
          </div>
          {data.envelope.status === "completed" ? (
            <a
              href={`/api/v1/envelopes/${id}/download`}
              className="btn-primary focus-ring px-5 py-3 text-sm"
            >
              Descarcă PDF sigilat
            </a>
          ) : null}
        </div>
      </div>

      <p className="mb-4 text-sm text-muted">
        Cum se verifică un document semnat? Vezi{" "}
        <Link href="/docs/ghid-semnare#verificare" className="text-accent underline">
          ghidul de semnare
        </Link>
        .
      </p>

      <div className="grid gap-4 lg:grid-cols-[1.1fr_0.9fr]">
        <section className="surface rounded-3xl p-6">
          <h2 className="font-display text-2xl">Semnatari</h2>
          <div className="mt-4 space-y-3">
            {data.signers.map((s) => (
              <div
                key={s.id}
                className="rounded-2xl border border-line bg-white/80 px-4 py-3"
              >
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="font-medium">{s.name}</p>
                    <p className="text-sm text-muted">{s.email}</p>
                  </div>
                  <span className="text-xs font-semibold uppercase tracking-wide text-accent">
                    {s.status}
                  </span>
                </div>
                {s.signUrl && s.status !== "signed" ? (
                  <a
                    href={s.signUrl}
                    className="mt-2 inline-block text-sm text-accent underline"
                    target="_blank"
                    rel="noreferrer"
                  >
                    Deschide linkul de semnare
                  </a>
                ) : null}
              </div>
            ))}
          </div>
          <div className="mt-6 rounded-2xl bg-[#f7f8fb] p-4 text-sm text-muted">
            <p>
              Hash document:{" "}
              <code className="text-ink">{data.envelope.documentHash}</code>
            </p>
            {data.envelope.sealedHash ? (
              <p className="mt-2">
                Hash sigilat:{" "}
                <code className="text-ink">{data.envelope.sealedHash}</code>
              </p>
            ) : null}
          </div>
        </section>

        <section className="surface rounded-3xl p-6">
          <h2 className="font-display text-2xl">Jurnal de audit</h2>
          <ol className="mt-4 space-y-3">
            {data.audit
              .slice()
              .reverse()
              .map((a) => (
                <li key={a.id} className="border-l-2 border-accent/30 pl-3">
                  <p className="text-sm font-medium text-ink">{a.event}</p>
                  <p className="text-xs text-muted">
                    {a.createdAt.toLocaleString("ro-RO")}
                    {a.detail ? ` · ${a.detail}` : ""}
                  </p>
                  <p className="mt-1 font-mono text-[10px] text-muted">
                    {a.hash.slice(0, 20)}…
                  </p>
                </li>
              ))}
          </ol>
        </section>
      </div>
    </AppShell>
  );
}
