import { OG_CONTENT_TYPE, OG_SIZE, renderOg } from "@/components/marketing/og";

export const alt = "Prețurile DeAcord";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default function Image() {
  return renderOg({
    eyebrow: "Prețuri",
    title: "Plătești per utilizator. Semnatarii, niciodată.",
    sub: "Planuri lunare sau anuale, fără TVA. Plan gratuit pentru un utilizator.",
  });
}
