import type { Metadata } from "next";
import { OutboxView } from "@/components/account/outbox-view";
import { PageHeader } from "@/components/ui";
import { requireAuthContext } from "@/lib/auth";
import { configuredChannels } from "@/lib/notify";

export const metadata: Metadata = { title: "Mesaje trimise" };

function one(v: string | string[] | undefined) {
  return (Array.isArray(v) ? v[0] : v) ?? "";
}

export default async function OutboxPage({ searchParams }: PageProps<"/app/outbox">) {
  await requireAuthContext();
  const sp = await searchParams;
  const initial = {
    channel: one(sp.channel),
    kind: one(sp.kind),
    recipient: one(sp.recipient),
    envelopeId: one(sp.envelopeId),
  };
  const system = {
    channels: configuredChannels(),
    environment: process.env.NODE_ENV === "production" ? "production" : "development",
  };
  return (
    <>
      <PageHeader
        title="Mesaje trimise"
        description="Toate emailurile și SMS-urile trimise de organizație — invitații, remindere, coduri și notificări."
      />
      <OutboxView initial={initial} system={system} />
    </>
  );
}
