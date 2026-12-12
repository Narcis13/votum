import type { MetadataRoute } from "next";
import { company } from "@/lib/company";

/** Paginile publice indexabile. Data de modificare: ultima actualizare a conținutului. */
const PAGES: Array<{ path: string; priority: number; changeFrequency: "weekly" | "monthly" | "yearly" }> = [
  { path: "/", priority: 1, changeFrequency: "weekly" },
  { path: "/preturi", priority: 0.9, changeFrequency: "monthly" },
  { path: "/functionalitati", priority: 0.9, changeFrequency: "monthly" },
  { path: "/securitate", priority: 0.8, changeFrequency: "monthly" },
  { path: "/api-semnatura-electronica", priority: 0.8, changeFrequency: "monthly" },
  { path: "/intrebari-frecvente", priority: 0.7, changeFrequency: "monthly" },
  { path: "/verify", priority: 0.7, changeFrequency: "monthly" },
  { path: "/docs", priority: 0.6, changeFrequency: "monthly" },
  { path: "/docs/ghid-semnare", priority: 0.6, changeFrequency: "monthly" },
  { path: "/docs/api", priority: 0.6, changeFrequency: "monthly" },
  { path: "/contact", priority: 0.5, changeFrequency: "yearly" },
  { path: "/termeni", priority: 0.3, changeFrequency: "yearly" },
  { path: "/confidentialitate", priority: 0.3, changeFrequency: "yearly" },
  { path: "/cookies", priority: 0.3, changeFrequency: "yearly" },
  { path: "/dpa", priority: 0.3, changeFrequency: "yearly" },
];

const LAST_MODIFIED = new Date("2026-12-12");

export default function sitemap(): MetadataRoute.Sitemap {
  return PAGES.map((p) => ({
    url: `${company.siteUrl}${p.path === "/" ? "" : p.path}`,
    lastModified: LAST_MODIFIED,
    changeFrequency: p.changeFrequency,
    priority: p.priority,
  }));
}
