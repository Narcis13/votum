import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "DeAcord — semnătură electronică",
    short_name: "DeAcord",
    description: "Trimite documente la semnat prin email, SMS sau WhatsApp. Sigiliu PAdES și jurnal de audit.",
    lang: "ro",
    start_url: "/app",
    scope: "/",
    display: "standalone",
    background_color: "#0e1014",
    theme_color: "#0e1014",
    icons: [
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml" },
      { src: "/apple-icon.png", sizes: "180x180", type: "image/png" },
      { src: "/favicon.ico", sizes: "48x48 32x32 16x16", type: "image/x-icon" },
    ],
  };
}
