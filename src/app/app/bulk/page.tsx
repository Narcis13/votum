import type { Metadata } from "next";
import { BulkUpgrade } from "@/components/bulk/bulk-upgrade";
import { BulkList } from "@/components/bulk/bulk-views";
import { Button, PageHeader } from "@/components/ui";
import { canManageOrg, requireAuthContext } from "@/lib/auth";

export const metadata: Metadata = { title: "Trimitere în masă" };

export default async function BulkPage() {
  const ctx = await requireAuthContext();
  const enabled = ctx.plan.features.bulkSend;
  return (
    <>
      <PageHeader
        title="Trimitere în masă"
        description="Un șablon + o listă = câte un plic separat pentru fiecare rând."
        actions={
          enabled ? (
            <Button variant="primary" href="/app/bulk/new" data-testid="bulk-new">
              Trimitere nouă
            </Button>
          ) : undefined
        }
      />
      {enabled ? <BulkList /> : <BulkUpgrade canManage={canManageOrg(ctx)} />}
    </>
  );
}
