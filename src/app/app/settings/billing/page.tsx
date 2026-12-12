import type { Metadata } from "next";
import { BillingView } from "@/components/billing/billing-view";
import { PageHeader } from "@/components/ui";
import { requireAuthContext } from "@/lib/auth";

export const metadata: Metadata = { title: "Abonament" };

export default async function BillingPage({ searchParams }: PageProps<"/app/settings/billing">) {
  await requireAuthContext();
  const sp = await searchParams;
  const checkout = sp.checkout === "success" || sp.checkout === "cancel" ? sp.checkout : null;
  return (
    <>
      <PageHeader title="Abonament" description="Planul organizației, consumul lunii și facturarea." />
      <BillingView checkout={checkout} />
    </>
  );
}
