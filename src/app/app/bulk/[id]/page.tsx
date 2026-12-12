import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BatchView } from "@/components/bulk/bulk-views";
import { PageHeader } from "@/components/ui";
import { requireAuthContext } from "@/lib/auth";
import { getBatch } from "@/lib/bulk";

export const metadata: Metadata = { title: "Trimitere în masă" };

export default async function BatchPage({ params }: PageProps<"/app/bulk/[id]">) {
  const ctx = await requireAuthContext();
  const { id } = await params;
  let name: string;
  try {
    name = getBatch(ctx, id).name;
  } catch {
    notFound();
  }
  return (
    <>
      <PageHeader title={name} back={{ href: "/app/bulk", label: "Trimitere în masă" }} />
      <BatchView id={id} />
    </>
  );
}
