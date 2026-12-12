import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { MARK_PATHS } from "@/components/brand";
import { SIGNATURE_PATHS } from "@/components/marketing/mockups/signature";

/**
 * Imaginile Open Graph (1200×630): pânză închisă, marca, titlu mare, o linie de
 * subtitlu și o „hârtie” albă cu o semnătură. Doar flexbox (cerință next/og).
 * Fonturile sunt subseturi TTF din public/fonts (latin + ă â î ș ț).
 */
export const OG_SIZE = { width: 1200, height: 630 };
export const OG_CONTENT_TYPE = "image/png";

const fonts = Promise.all([
  readFile(join(process.cwd(), "public/fonts/Inter-ExtraBold.ttf")),
  readFile(join(process.cwd(), "public/fonts/Inter-Regular.ttf")),
]);

const C = {
  bg: "#0e1014",
  line: "#262c36",
  text: "#eef1f6",
  muted: "#9aa3b2",
  accent: "#4f8cff",
  paper: "#fbfaf7",
  ink: "#1b1e24",
};

export async function renderOg({ eyebrow, title, sub }: { eyebrow: string; title: string; sub: string }) {
  const [bold, regular] = await fonts;
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          background: C.bg,
          color: C.text,
          fontFamily: "Inter",
          position: "relative",
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", padding: "64px 0 64px 72px", width: 780 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
            <svg width="44" height="44" viewBox="0 0 64 64">
              <rect width="64" height="64" rx="15" fill="#1d222b" />
              <path d={MARK_PATHS.short} stroke={C.accent} strokeWidth={MARK_PATHS.strokeWidth} strokeLinecap="round" fill="none" />
              <path d={MARK_PATHS.long} stroke={C.accent} strokeWidth={MARK_PATHS.strokeWidth} strokeLinecap="round" fill="none" />
            </svg>
            <span style={{ fontSize: 34, fontWeight: 800, letterSpacing: -1.2 }}>deacord</span>
          </div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <span style={{ fontSize: 20, fontWeight: 400, letterSpacing: 2.4, color: C.muted, textTransform: "uppercase" }}>{eyebrow}</span>
            <span style={{ marginTop: 22, fontSize: 70, fontWeight: 800, lineHeight: 1.02, letterSpacing: -2.8 }}>{title}</span>
            <span style={{ marginTop: 26, fontSize: 26, fontWeight: 400, lineHeight: 1.4, color: C.muted }}>{sub}</span>
          </div>
        </div>
        {/* Hârtia: un colț de contract cu semnătura, tăiat de marginea imaginii. */}
        <div
          style={{
            position: "absolute",
            right: -40,
            top: 92,
            width: 360,
            height: 600,
            background: C.paper,
            borderRadius: 6,
            display: "flex",
            flexDirection: "column",
            padding: "40px 36px",
          }}
        >
          {[100, 92, 96, 70, 0, 100, 74].map((w, i) => (
            <div key={i} style={{ height: w ? 8 : 18, width: `${w}%`, background: w ? "#d9d6cf" : "transparent", borderRadius: 4, marginBottom: 14 }} />
          ))}
          <div style={{ display: "flex", marginTop: 96, borderTop: `2px solid ${C.ink}`, width: 220, paddingTop: 10, fontSize: 16, color: "#6b6f78" }}>
            Beneficiar
          </div>
          <svg width="230" height="84" viewBox="0 0 216 78" style={{ position: "absolute", left: 36, top: 214 }}>
            <path d={SIGNATURE_PATHS.main} stroke={C.accent} strokeWidth="3.2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
            <path d={SIGNATURE_PATHS.flourish} stroke={C.accent} strokeWidth="2.6" fill="none" strokeLinecap="round" />
          </svg>
        </div>
        <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 1, background: C.line }} />
      </div>
    ),
    {
      ...OG_SIZE,
      fonts: [
        { name: "Inter", data: bold, weight: 800, style: "normal" },
        { name: "Inter", data: regular, weight: 400, style: "normal" },
      ],
    },
  );
}
