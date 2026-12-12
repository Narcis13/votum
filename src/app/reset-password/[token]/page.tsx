import type { Metadata } from "next";
import { SecurityAside } from "@/components/shell/auth-asides";
import { AuthFrame } from "@/components/shell/auth-frame";
import { ResetForm } from "./reset-form";

export const metadata: Metadata = {
  title: "Parolă nouă",
  robots: { index: false, follow: false },
};

export default async function ResetPasswordPage({ params }: PageProps<"/reset-password/[token]">) {
  const { token } = await params;
  return (
    <AuthFrame aside={<SecurityAside />}>
      <ResetForm token={token} />
    </AuthFrame>
  );
}
