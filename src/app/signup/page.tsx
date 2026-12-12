import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { SignupAside } from "@/components/shell/auth-asides";
import { AuthFrame } from "@/components/shell/auth-frame";
import { getAuthContext } from "@/lib/auth";
import { PLANS, type PlanId } from "@/lib/plans";
import { SignupForm } from "./signup-form";

export const metadata: Metadata = {
  title: "Creează cont",
  description: "14 zile DeAcord Pro gratuit, fără card. Trimite primul document la semnat în câteva minute.",
};

export default async function SignupPage({ searchParams }: PageProps<"/signup">) {
  const sp = await searchParams;
  const invite = typeof sp.invite === "string" && sp.invite ? sp.invite : null;
  if (await getAuthContext()) redirect(invite ? `/invite/${encodeURIComponent(invite)}` : "/app");
  const planId = typeof sp.plan === "string" && sp.plan in PLANS ? (sp.plan as PlanId) : null;
  const plan = planId ? { id: planId, name: PLANS[planId].name } : null;
  const loginHref = invite ? `/login?next=${encodeURIComponent(`/invite/${invite}`)}` : "/login";

  return (
    <AuthFrame
      aside={<SignupAside />}
      topRight={
        <>
          <span className="max-sm:hidden">Ai deja cont? </span>
          <Link href={loginHref} className="link font-semibold">
            Intră
          </Link>
        </>
      }
    >
      <SignupForm invite={invite} plan={plan} loginHref={loginHref} />
    </AuthFrame>
  );
}
