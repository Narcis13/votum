import type { Metadata } from "next";
import { TeamView } from "@/components/account/team-view";
import { requireAuthContext } from "@/lib/auth";
import { configuredChannels } from "@/lib/notify";

export const metadata: Metadata = { title: "Echipă" };

export default async function TeamPage() {
  const ctx = await requireAuthContext();
  return (
    <TeamView
      me={{ userId: ctx.user.id, role: ctx.role }}
      teamsEnabled={ctx.plan.features.teams}
      devInbox={!configuredChannels().email}
    />
  );
}
