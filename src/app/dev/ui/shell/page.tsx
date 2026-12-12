import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AppShellFrame, type ShellBilling } from "@/components/shell/app-shell";
import { Button, EmptyState, PageHeader, SegmentedControl } from "@/components/ui";

export const metadata: Metadata = { title: "Cadru aplicație", robots: { index: false, follow: false } };

const BILLING: Record<string, ShellBilling> = {
  trial: { kind: "trial", daysLeft: 9, totalDays: 14, planName: "Pro" },
  expired: { kind: "trial-expired", planName: "Personal" },
  pastdue: { kind: "past-due", planName: "Business" },
  active: { kind: "active", planName: "Pro" },
  free: { kind: "free", planName: "Personal" },
};

/** Previzualizarea cadrului /app cu date fictive (doar în dezvoltare). ?billing=trial|expired|pastdue|active|free */
export default async function ShellPreview({ searchParams }: PageProps<"/dev/ui/shell">) {
  if (process.env.NODE_ENV === "production") notFound();
  const sp = await searchParams;
  const key = typeof sp.billing === "string" && sp.billing in BILLING ? sp.billing : "trial";
  const billing = BILLING[key];
  const pro = billing.kind === "trial" || (billing.kind === "active" && billing.planName === "Pro");

  return (
    <AppShellFrame
      user={{ name: "Ana Demo", email: "demo@deacord.eu" }}
      org={{ id: "org_demo", name: "Demo SRL" }}
      role="owner"
      orgs={[
        { id: "org_demo", name: "Demo SRL", role: "owner" },
        { id: "org_alfa", name: "Alfa Construct SRL", role: "member" },
      ]}
      features={{ bulkSend: pro, teams: pro, api: pro }}
      billing={billing}
    >
      <PageHeader
        title="Documente"
        description="Tot ce ai trimis la semnat, cu statusul fiecărui semnatar."
        actions={
          <Button variant="primary" href="/app/new">
            Trimite la semnat
          </Button>
        }
      />
      <div className="mb-5">
        <SegmentedControl
          label="Stare abonament (previzualizare)"
          value={key}
          options={Object.keys(BILLING).map((k) => ({ value: k, label: k, href: `/dev/ui/shell?billing=${k}` }))}
        />
      </div>
      <EmptyState
        title="Niciun document încă"
        description="Încarcă un PDF, adaugă semnatarii și trimite-l la semnat. Durează câteva minute."
        action={
          <Button variant="primary" href="/app/new">
            Trimite primul document
          </Button>
        }
      />
    </AppShellFrame>
  );
}
