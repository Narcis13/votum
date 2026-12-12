import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { LoginAside } from "@/components/shell/auth-asides";
import { AuthFrame } from "@/components/shell/auth-frame";
import { getAuthContext, getSessionRow } from "@/lib/auth";
import { safeNext } from "@/lib/client/api";
import { LoginForm } from "./login-form";

export const metadata: Metadata = {
  title: "Autentificare",
  description: "Intră în contul tău DeAcord.",
};

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const sp = await searchParams;
  const next = safeNext(typeof sp.next === "string" ? sp.next : null);
  if (await getAuthContext()) redirect(next);
  const pending = (await getSessionRow())?.twoFactorPending ?? false;

  return (
    <AuthFrame
      aside={<LoginAside />}
      topRight={
        <>
          <span className="max-sm:hidden">Nu ai cont? </span>
          <Link href="/signup" className="link font-semibold">
            Creează cont
          </Link>
        </>
      }
    >
      <LoginForm next={next} initialStep={pending ? "2fa" : "credentials"} showDemo={process.env.NODE_ENV !== "production"} />
    </AuthFrame>
  );
}
