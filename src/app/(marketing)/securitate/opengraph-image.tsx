import { OG_CONTENT_TYPE, OG_SIZE, renderOg } from "@/components/marketing/og";

export const alt = "Valoare juridică și securitate DeAcord";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default function Image() {
  return renderOg({
    eyebrow: "Valoare juridică și securitate",
    title: "Ce semnează, de fapt, semnatarii tăi.",
    sub: "Semnătură simplă și avansată, sigiliu PAdES, jurnal înlănțuit, verificare offline.",
  });
}
