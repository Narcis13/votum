import type { Metadata } from "next";
import { company, isPlaceholder } from "@/lib/company";
import { PLAN_ORDER, PLANS } from "@/lib/plans";

/** Metadate per pagină: titlu, descriere, canonical și Open Graph. */
export function pageMetadata({
  path,
  title,
  description,
  absoluteTitle = false,
}: {
  path: string;
  title: string;
  description: string;
  absoluteTitle?: boolean;
}): Metadata {
  const ogTitle = absoluteTitle ? title : `${title} · DeAcord`;
  return {
    title: absoluteTitle ? { absolute: title } : title,
    description,
    alternates: { canonical: path },
    openGraph: {
      type: "website",
      locale: "ro_RO",
      siteName: "DeAcord",
      url: path,
      title: ogTitle,
      description,
    },
    twitter: { card: "summary_large_image", title: ogTitle, description },
  };
}

export function organizationJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: company.brand,
    ...(isPlaceholder(company.legalName) ? {} : { legalName: company.legalName }),
    url: company.siteUrl,
    email: company.email,
    areaServed: "RO",
    contactPoint: {
      "@type": "ContactPoint",
      contactType: "customer support",
      email: company.supportEmail,
      availableLanguage: ["ro"],
    },
  };
}

export function softwareJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: "DeAcord",
    applicationCategory: "BusinessApplication",
    operatingSystem: "Web",
    url: company.siteUrl,
    inLanguage: "ro",
    description:
      "Semnătură electronică simplă și avansată cu OTP pentru firmele din România: trimitere prin email, SMS sau WhatsApp, sigiliu PAdES și verificare offline.",
    offers: PLAN_ORDER.filter((id) => PLANS[id].priceMonthly != null).map((id) => ({
      "@type": "Offer",
      name: PLANS[id].name,
      price: String(PLANS[id].priceMonthly),
      priceCurrency: "RON",
      description: PLANS[id].tagline,
      url: `${company.siteUrl}/preturi`,
    })),
  };
}
