import type { Metadata } from "next";
import { SecurityAside } from "@/components/shell/auth-asides";
import { AuthFrame } from "@/components/shell/auth-frame";
import { getAuthContext } from "@/lib/auth";
import { VerifyEmail } from "./verify-email";

export const metadata: Metadata = {
  title: "Confirmare email",
  robots: { index: false, follow: false },
};

export default async function VerifyEmailPage({ params }: PageProps<"/verify-email/[token]">) {
  const { token } = await params;
  const signedIn = Boolean(await getAuthContext());
  return (
    <AuthFrame aside={<SecurityAside />}>
      <VerifyEmail token={token} signedIn={signedIn} />
    </AuthFrame>
  );
}
