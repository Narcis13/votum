import { SystemMessage } from "@/components/shell/system-page";
import { Button } from "@/components/ui/button";

export default function AppNotFound() {
  return (
    <div className="flex min-h-[60vh] items-center">
      <SystemMessage
        code="Eroare 404"
        title="Nu am găsit ce căutai"
        actions={
          <>
            <Button href="/app" variant="primary">
              Înapoi la documente
            </Button>
            <Button href="/app/templates" variant="ghost">
              Șabloane
            </Button>
          </>
        }
      >
        Documentul sau pagina nu există, a fost șters sau aparține altei organizații. Dacă faci parte din mai multe
        organizații, verifică pe care o ai activă în bara laterală.
      </SystemMessage>
    </div>
  );
}
