import { redirect } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { getCurrentUser } from "@/lib/auth";
import { NewEnvelopeForm } from "@/components/new-envelope-form";

export default async function NewEnvelopePage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  return (
    <AppShell userName={user.name}>
      <div className="max-w-2xl">
        <h1 className="font-display text-4xl tracking-tight">
          Trimite la semnat
        </h1>
        <p className="mt-2 text-muted">
          Zero fricțiune: încarci PDF-ul, adaugi semnatarul, trimiți linkul.
        </p>
        <NewEnvelopeForm />
      </div>
    </AppShell>
  );
}
