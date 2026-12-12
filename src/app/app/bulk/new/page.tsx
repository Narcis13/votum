import type { Metadata } from "next";
import { BulkUpgrade } from "@/components/bulk/bulk-upgrade";
import { BulkWizard } from "@/components/bulk/bulk-wizard";
import { PageHeader } from "@/components/ui";
import { canManageOrg, requireAuthContext } from "@/lib/auth";

export const metadata: Metadata = { title: "Trimitere în masă nouă" };

export default async function NewBulkPage({ searchParams }: PageProps<"/app/bulk/new">) {
  const ctx = await requireAuthContext();
  const sp = await searchParams;
  const template = typeof sp.template === "string" && sp.template ? sp.template : null;
  return (
    <>
      <PageHeader
        title="Trimitere în masă nouă"
        back={{ href: "/app/bulk", label: "Trimitere în masă" }}
      />
      {ctx.plan.features.bulkSend ? (
        <BulkWizard initialTemplateId={template} />
      ) : (
        <BulkUpgrade canManage={canManageOrg(ctx)} />
      )}
    </>
  );
}
