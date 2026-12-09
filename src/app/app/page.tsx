import Link from "next/link";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { getCurrentUser } from "@/lib/auth";
import { listEnvelopes } from "@/lib/envelopes";

export default async function AppHome() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const envelopes = await listEnvelopes(user.id);

  return (
    <AppShell userName={user.name}>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-4xl tracking-tight">Documente</h1>
          <p className="mt-2 text-muted">
            Tot ce ai trimis la semnat, cu status în timp real.
          </p>
        </div>
        <Link href="/app/new" className="btn-primary focus-ring px-5 py-3 text-sm">
          Trimite document
        </Link>
      </div>

      <div className="mt-8 space-y-3">
        {envelopes.length === 0 ? (
          <div className="surface rounded-3xl p-10 text-center">
            <p className="font-display text-2xl">Niciun document încă</p>
            <p className="mt-2 text-muted">
              Încarcă un PDF și trimite-l la semnat în sub un minut.
            </p>
            <Link
              href="/app/new"
              className="btn-primary focus-ring mt-6 inline-flex px-5 py-3 text-sm"
            >
              Creează primul envelope
            </Link>
          </div>
        ) : (
          envelopes.map((e) => (
            <Link
              key={e.id}
              href={`/app/envelopes/${e.id}`}
              className="surface flex items-center justify-between gap-4 rounded-2xl px-5 py-4 transition hover:-translate-y-0.5"
            >
              <div>
                <p className="font-medium text-ink">{e.title}</p>
                <p className="mt-1 text-sm text-muted">
                  {e.fileName} · {e.createdAt.toLocaleString("ro-RO")}
                </p>
              </div>
              <StatusPill status={e.status} />
            </Link>
          ))
        )}
      </div>
    </AppShell>
  );
}

function StatusPill({ status }: { status: string }) {
  const map: Record<string, string> = {
    draft: "bg-mist text-ink-soft",
    sent: "bg-blue-50 text-accent",
    completed: "bg-emerald-50 text-ok",
    voided: "bg-red-50 text-seal",
  };
  const labels: Record<string, string> = {
    draft: "Ciornă",
    sent: "În curs",
    completed: "Finalizat",
    voided: "Anulat",
  };
  return (
    <span
      className={`rounded-full px-3 py-1 text-xs font-semibold ${map[status] || "bg-mist"}`}
    >
      {labels[status] || status}
    </span>
  );
}
