import type { Metadata } from "next";
import { InviteAside } from "@/components/shell/auth-asides";
import { AuthFrame } from "@/components/shell/auth-frame";
import { getAuthContext } from "@/lib/auth";
import { InviteView } from "./invite-view";

export const metadata: Metadata = {
  title: "Invitație în echipă",
  robots: { index: false, follow: false },
};

export default async function InvitePage({ params }: PageProps<"/invite/[token]">) {
  const { token } = await params;
  const ctx = await getAuthContext();
  return (
    <AuthFrame aside={<InviteAside />}>
      <InviteView token={token} viewer={ctx ? { name: ctx.user.name, email: ctx.user.email } : null} />
    </AuthFrame>
  );
}
