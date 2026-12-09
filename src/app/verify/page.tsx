import type { Metadata } from "next";
import { DocsHeader } from "@/components/docs-nav";
import { VerifyClient } from "@/components/verify/verify-client";
import { getSealIdentity } from "@/lib/pades/keystore";

export const metadata: Metadata = {
  title: "Verifică un document · Votum",
  description: "Verificare offline a PDF-urilor sigilate de Votum. Fișierul nu părăsește dispozitivul.",
};

export const dynamic = "force-dynamic";

export default function VerifyPage() {
  const { trustAnchorsPem, mode } = getSealIdentity();
  return (
    <div className="mx-auto max-w-3xl px-5 py-10 md:px-8">
      <DocsHeader active="/verify" />
      <h1 className="font-display text-5xl tracking-tight">Verifică un document</h1>
      <p className="mt-4 text-lg text-muted">
        Trage aici un PDF semnat cu Votum. Verificarea rulează{" "}
        <strong className="text-ink">integral în browserul tău</strong>: fișierul nu
        este trimis nicăieri. După ce pagina s-a încărcat, merge și fără internet.
      </p>
      <VerifyClient trustAnchorsPem={trustAnchorsPem} devMode={mode === "dev"} />
    </div>
  );
}
