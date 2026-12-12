import { getSealIdentity } from "@/lib/pades/keystore";

/** Ancora de încredere (PEM) pentru verificare offline. Se poate păstra local. */
export async function GET() {
  const { trustAnchorsPem, mode } = getSealIdentity();
  return new Response(trustAnchorsPem.join("\n"), {
    headers: {
      "Content-Type": "application/x-pem-file",
      "Content-Disposition": 'inline; filename="deacord-root.pem"',
      "X-DeAcord-Seal-Mode": mode,
      "Cache-Control": "public, max-age=3600",
    },
  });
}
