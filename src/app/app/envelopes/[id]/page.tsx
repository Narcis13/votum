import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { requireAuthContext } from "@/lib/auth";
import { getEnvelopeDetail } from "@/lib/envelopes";
import { EnvelopeView } from "@/components/envelopes/detail/envelope-view";
import { orgTags, planInfo } from "@/components/envelopes/server-data";

function load(ctx: Awaited<ReturnType<typeof requireAuthContext>>, id: string) {
  try {
    return getEnvelopeDetail(ctx, id);
  } catch {
    return null;
  }
}

export async function generateMetadata({ params }: PageProps<"/app/envelopes/[id]">): Promise<Metadata> {
  const ctx = await requireAuthContext();
  const { id } = await params;
  const d = load(ctx, id);
  return { title: d?.title ?? "Document" };
}

export default async function EnvelopePage({ params }: PageProps<"/app/envelopes/[id]">) {
  const ctx = await requireAuthContext();
  const { id } = await params;
  const detail = load(ctx, id);
  if (!detail) notFound();
  if (detail.status === "draft") redirect(`/app/new?draft=${detail.id}`);
  return (
    <EnvelopeView
      key={detail.id}
      initial={detail}
      plan={planInfo(ctx)}
      tagSuggestions={orgTags(ctx.org.id).map((t) => t.tag)}
    />
  );
}
