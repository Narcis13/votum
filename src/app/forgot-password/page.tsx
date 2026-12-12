import type { Metadata } from "next";
import Link from "next/link";
import { SecurityAside } from "@/components/shell/auth-asides";
import { AuthFrame } from "@/components/shell/auth-frame";
import { ForgotForm } from "./forgot-form";

export const metadata: Metadata = {
  title: "Ai uitat parola",
  description: "Primește pe email un link pentru a seta o parolă nouă.",
};

export default function ForgotPasswordPage() {
  return (
    <AuthFrame
      aside={<SecurityAside />}
      topRight={
        <Link href="/login" className="link font-semibold">
          Intră în cont
        </Link>
      }
    >
      <ForgotForm />
    </AuthFrame>
  );
}
