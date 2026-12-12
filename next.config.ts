import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Imagine Docker mică: server autonom în .next/standalone.
  output: "standalone",
  // NEXT_DIST_DIR permite mai multe servere dev în paralel pe același checkout.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  serverExternalPackages: ["better-sqlite3", "nodemailer"],
  // Fișiere citite cu fs la rulare (fonturile certificatului, migrările SQL):
  // trebuie incluse explicit în build-ul standalone.
  outputFileTracingIncludes: {
    "/**": ["./src/lib/pdf/fonts/**", "./drizzle/**"],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
