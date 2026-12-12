import type { Metadata } from "next";
import Link from "next/link";
import { SystemPage } from "@/components/shell/system-page";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "Pagina nu există" };

export default function NotFound() {
  return (
    <SystemPage
      code="Eroare 404"
      title="Pagina aceasta nu există"
      actions={
        <>
          <Button href="/" variant="primary" size="lg">
            Pagina principală
          </Button>
          <Button href="/app" size="lg" variant="ghost">
            Documentele mele
          </Button>
        </>
      }
      footnote={
        <>
          Ai primit un link de semnare? Deschide-l direct din emailul, SMS-ul sau mesajul WhatsApp primit. Cauți ceva
          anume? Vezi{" "}
          <Link href="/docs/ghid-semnare" className="text-muted underline-offset-2 hover:text-text hover:underline">
            ghidul de utilizare
          </Link>
          .
        </>
      }
    >
      Adresa poate fi greșită sau pagina a fost mutată. Verifică linkul sau pornește de la una dintre paginile de mai jos.
    </SystemPage>
  );
}
