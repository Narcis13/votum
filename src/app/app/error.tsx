"use client";

import { useEffect } from "react";
import { SystemMessage } from "@/components/shell/system-page";
import { Button } from "@/components/ui/button";

export default function AppError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  const digest = error instanceof Error && "digest" in error ? String((error as Error & { digest?: string }).digest ?? "") : "";

  return (
    <div className="flex min-h-[60vh] items-center">
      <SystemMessage
        code="Eroare"
        title="Pagina nu s-a putut încărca"
        actions={
          <>
            <Button variant="primary" onClick={() => retry()}>
              Încearcă din nou
            </Button>
            <Button href="/app" variant="ghost">
              Înapoi la documente
            </Button>
          </>
        }
        footnote={
          digest ? (
            <>
              Cod eroare: <span className="mono text-muted">{digest}</span>
            </>
          ) : undefined
        }
      >
        A apărut o eroare neașteptată. Ce era deja salvat nu s-a pierdut.
      </SystemMessage>
    </div>
  );
}
