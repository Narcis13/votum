"use client";

import { useEffect } from "react";
import { SystemPage } from "@/components/shell/system-page";
import { Button } from "@/components/ui/button";

export default function RootError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  const digest = error instanceof Error && "digest" in error ? String((error as Error & { digest?: string }).digest ?? "") : "";

  return (
    <SystemPage
      code="Eroare"
      title="Ceva n-a mers"
      actions={
        <>
          <Button variant="primary" size="lg" onClick={() => retry()}>
            Încearcă din nou
          </Button>
          <Button href="/" size="lg" variant="ghost">
            Pagina principală
          </Button>
        </>
      }
      footnote={
        digest ? (
          <>
            Dacă problema persistă, trimite-ne codul <span className="mono text-muted">{digest}</span> — ne ajută să o
            găsim repede.
          </>
        ) : undefined
      }
    >
      A apărut o eroare neașteptată. Nu s-a pierdut nimic din ce era deja salvat.
    </SystemPage>
  );
}
