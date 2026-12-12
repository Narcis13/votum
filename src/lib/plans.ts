/**
 * Planuri DeAcord — sursa unică de adevăr pentru prețuri și limite.
 * Folosit de site-ul de marketing (/preturi), de facturare și de verificările
 * de limită din backend. Prețuri în RON, fără TVA, per utilizator (expeditor).
 */
export type PlanId = "personal" | "business" | "pro" | "enterprise";

export type Plan = {
  id: PlanId;
  name: string;
  tagline: string;
  /** RON / utilizator / lună la plata lunară; null = ofertă personalizată. */
  priceMonthly: number | null;
  /** RON / utilizator / lună la plata anuală. */
  priceYearly: number | null;
  limits: {
    /** Plicuri trimise pe lună per organizație; null = nelimitat. */
    envelopesPerMonth: number | null;
    signersPerEnvelope: number;
    documentsPerEnvelope: number;
    maxFileMb: number;
    /** null = nelimitat */
    templates: number | null;
    /** Trimiteri API incluse pe lună (0 = fără API). */
    apiSendsIncluded: number;
  };
  features: {
    signingOrder: boolean;
    smsWhatsapp: boolean;
    advancedSignature: boolean;
    bulkSend: boolean;
    teams: boolean;
    api: boolean;
    webhooks: boolean;
    editAfterSend: boolean;
    tags: boolean;
    branding: boolean;
    prioritySupport: boolean;
  };
};

export const TRIAL_DAYS = 14;
/** RON per trimitere API peste cele incluse. */
export const API_OVERAGE_RON = 0.8;

export const PLANS: Record<PlanId, Plan> = {
  personal: {
    id: "personal",
    name: "Personal",
    tagline: "Pentru semnături ocazionale. Gratuit, fără card.",
    priceMonthly: 0,
    priceYearly: 0,
    limits: {
      envelopesPerMonth: 5,
      signersPerEnvelope: 3,
      documentsPerEnvelope: 1,
      maxFileMb: 2,
      templates: 1,
      apiSendsIncluded: 0,
    },
    features: {
      signingOrder: false,
      smsWhatsapp: false,
      advancedSignature: false,
      bulkSend: false,
      teams: false,
      api: false,
      webhooks: false,
      editAfterSend: false,
      tags: false,
      branding: false,
      prioritySupport: false,
    },
  },
  business: {
    id: "business",
    name: "Business",
    tagline: "Documente nelimitate pentru firme mici.",
    priceMonthly: 19,
    priceYearly: 15,
    limits: {
      envelopesPerMonth: null,
      signersPerEnvelope: 10,
      documentsPerEnvelope: 3,
      maxFileMb: 5,
      templates: 10,
      apiSendsIncluded: 0,
    },
    features: {
      signingOrder: true,
      smsWhatsapp: true,
      advancedSignature: false,
      bulkSend: false,
      teams: false,
      api: false,
      webhooks: false,
      editAfterSend: false,
      tags: true,
      branding: false,
      prioritySupport: false,
    },
  },
  pro: {
    id: "pro",
    name: "Pro",
    tagline: "Semnătură avansată cu OTP, echipe, trimitere în masă și API.",
    priceMonthly: 39,
    priceYearly: 31,
    limits: {
      envelopesPerMonth: null,
      signersPerEnvelope: 50,
      documentsPerEnvelope: 10,
      maxFileMb: 15,
      templates: null,
      apiSendsIncluded: 50,
    },
    features: {
      signingOrder: true,
      smsWhatsapp: true,
      advancedSignature: true,
      bulkSend: true,
      teams: true,
      api: true,
      webhooks: true,
      editAfterSend: true,
      tags: true,
      branding: false,
      prioritySupport: true,
    },
  },
  enterprise: {
    id: "enterprise",
    name: "Enterprise",
    tagline: "Volum mare, branding propriu, integrări dedicate.",
    priceMonthly: null,
    priceYearly: null,
    limits: {
      envelopesPerMonth: null,
      signersPerEnvelope: 50,
      documentsPerEnvelope: 10,
      maxFileMb: 15,
      templates: null,
      apiSendsIncluded: 500,
    },
    features: {
      signingOrder: true,
      smsWhatsapp: true,
      advancedSignature: true,
      bulkSend: true,
      teams: true,
      api: true,
      webhooks: true,
      editAfterSend: true,
      tags: true,
      branding: true,
      prioritySupport: true,
    },
  },
};

export const PLAN_ORDER: PlanId[] = ["personal", "business", "pro", "enterprise"];

export function getPlan(planId: string | null | undefined): Plan {
  return PLANS[(planId as PlanId) ?? "personal"] ?? PLANS.personal;
}
