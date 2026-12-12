import { OG_CONTENT_TYPE, OG_SIZE, renderOg } from "@/components/marketing/og";

export const alt = "Verifică un document semnat cu DeAcord";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default function Image() {
  return renderOg({
    eyebrow: "Verificare",
    title: "Verifică un document semnat.",
    sub: "Sigiliu, semnatari și jurnal de audit, verificate în browser. Fișierul nu pleacă de pe dispozitiv.",
  });
}
