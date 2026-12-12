import { OG_CONTENT_TYPE, OG_SIZE, renderOg } from "@/components/marketing/og";

export const alt = "DeAcord: semnătură electronică pentru firmele din România";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default function Image() {
  return renderOg({
    eyebrow: "Semnătură electronică · eIDAS · Legea 214/2024",
    title: "De acord. Semnat.",
    sub: "Trimiți documente la semnat pe WhatsApp, SMS sau email. Primești un PDF sigilat, verificabil oricând.",
  });
}
