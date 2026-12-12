import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import { getSigningSession } from "@/lib/envelopes";
import { SignApp } from "@/components/sign/sign-app";
import type { SignSession } from "@/components/sign/types";

/** Pagina e privată: fără indexare, fără titlul documentului în metadate / OG. */
export const metadata: Metadata = {
  title: "Semnează documentul",
  description: "Link personal de semnare electronică DeAcord.",
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
  referrer: "no-referrer",
  openGraph: null,
  twitter: null,
};

export const viewport: Viewport = {
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
};

export const dynamic = "force-dynamic";

export default async function SignPage({ params }: PageProps<"/sign/[token]">) {
  const { token } = await params;
  let session: SignSession;
  try {
    // Sesiunea vine direct din bibliotecă (fără clipire goală la încărcare).
    session = getSigningSession(token) as SignSession;
  } catch (e) {
    if ((e as { status?: number })?.status === 404) notFound();
    throw e;
  }
  return <SignApp token={token} initial={session} />;
}
