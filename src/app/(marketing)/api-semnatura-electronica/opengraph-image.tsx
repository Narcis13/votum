import { OG_CONTENT_TYPE, OG_SIZE, renderOg } from "@/components/marketing/og";

export const alt = "API-ul de semnătură electronică DeAcord";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default function Image() {
  return renderOg({
    eyebrow: "API pentru dezvoltatori",
    title: "Semnături electronice trimise din codul tău.",
    sub: "REST, webhooks semnate HMAC, chei de test, OpenAPI.",
  });
}
