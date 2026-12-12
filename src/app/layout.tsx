import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import { ToastProvider } from "@/components/ui/toast";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin", "latin-ext"],
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "DeAcord — Semnătură electronică pentru firmele din România",
    template: "%s · DeAcord",
  },
  description:
    "Trimite documente la semnat prin email, SMS sau WhatsApp. Semnătură electronică simplă și avansată cu OTP, sigiliu PAdES și jurnal de audit, conform eIDAS și Legii 214/2024.",
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"),
  applicationName: "DeAcord",
  appleWebApp: { title: "DeAcord", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = {
  themeColor: "#0e1014",
  colorScheme: "dark",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ro" data-scroll-behavior="smooth" className={`${inter.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
