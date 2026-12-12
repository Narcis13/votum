import type { Metadata } from "next";
import { SettingsView } from "@/components/account/settings-view";
import { PageHeader } from "@/components/ui";
import { requireAuthContext } from "@/lib/auth";
import { configuredChannels } from "@/lib/notify";

export const metadata: Metadata = { title: "Profil și securitate" };

export default async function SettingsPage() {
  await requireAuthContext();
  return (
    <>
      <PageHeader title="Profil și securitate" description="Datele tale de cont, parola, verificarea în doi pași și dispozitivele conectate." />
      <SettingsView devInbox={!configuredChannels().email} />
    </>
  );
}
