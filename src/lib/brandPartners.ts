// Shared rules for brand partner applications. Used by the apply form and the server route,
// so the browser and the server check the same limits. Apps Script checks them again.

// Keep in step with the MARKET_SECTIONS titles in src/app/page.tsx and BRAND_CATEGORIES in apps-script/BrandPartners.gs.
export const BRAND_CATEGORIES = [
  "Technology",
  "Hitting",
  "Equipment",
  "Eyewear & Vision",
  "Clothing & Apparel",
  "Footwear",
  "Nutrition",
  "Player Services",
] as const;

export type BrandOffer = "code" | "program" | "intro";

export const BRAND_OFFERS: { value: BrandOffer; label: string; hint: string }[] = [
  { value: "code", label: "Member discount code", hint: "Shown only to verified members." },
  { value: "program", label: "Ambassador or affiliate program", hint: "Players apply through your own page." },
  { value: "intro", label: "Direct intros", hint: "Players send you their profile by email. Each player can reach you once every 60 days." },
];

export const LIMITS = {
  brandName: 60,
  website: 200,
  tagline: 70,
  description: 240,
  couponCode: 30,
  couponLabel: 30,
  programLink: 300,
  contactName: 80,
  contactRole: 60,
  contactEmail: 120,
  instagram: 60,
  notes: 600,
};

export interface BrandApplication {
  brandName: string;
  website: string;
  category: string;
  tagline: string;
  description: string;
  offers: BrandOffer[];
  couponCode: string;
  couponLabel: string;
  programLink: string;
  contactName: string;
  contactRole: string;
  contactEmail: string;
  instagram: string;
  notes: string;
  confirmAuthorized: boolean;
  confirmPlayerRules: boolean;
}

// What the Brand Deals tab gets for a live brand. Never add contact details here.
export interface LiveBrand {
  id: string;
  name: string;
  category: string;
  tagline: string;
  description: string;
  website: string;
  programLink: string;
  hasCode: boolean;
  couponLabel: string;
  directIntro: boolean;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function isWebAddress(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

// Adds https:// when someone types "brand.com".
export function normalizeWebAddress(value: string) {
  const trimmed = value.trim();
  if (!trimmed) return "";
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

const text = (value: unknown, max: number) => (typeof value === "string" ? value.trim().replace(/\s+/g, " ").slice(0, max) : "");

// Cleans an application and returns the first problem in plain words, or the clean copy.
export function checkBrandApplication(input: Record<string, unknown>): { ok: true; application: BrandApplication } | { ok: false; field: string; message: string } {
  const offers = Array.isArray(input.offers) ? input.offers.filter((offer): offer is BrandOffer => offer === "code" || offer === "program" || offer === "intro") : [];
  const application: BrandApplication = {
    brandName: text(input.brandName, LIMITS.brandName),
    website: normalizeWebAddress(text(input.website, LIMITS.website)),
    category: text(input.category, 40),
    tagline: text(input.tagline, LIMITS.tagline),
    description: text(input.description, LIMITS.description),
    offers: Array.from(new Set(offers)),
    couponCode: text(input.couponCode, LIMITS.couponCode),
    couponLabel: text(input.couponLabel, LIMITS.couponLabel),
    programLink: normalizeWebAddress(text(input.programLink, LIMITS.programLink)),
    contactName: text(input.contactName, LIMITS.contactName),
    contactRole: text(input.contactRole, LIMITS.contactRole),
    contactEmail: text(input.contactEmail, LIMITS.contactEmail).toLowerCase(),
    instagram: text(input.instagram, LIMITS.instagram).replace(/^@/, ""),
    notes: typeof input.notes === "string" ? input.notes.trim().slice(0, LIMITS.notes) : "",
    confirmAuthorized: input.confirmAuthorized === true,
    confirmPlayerRules: input.confirmPlayerRules === true,
  };

  if (application.brandName.length < 2) return { ok: false, field: "brandName", message: "Enter your brand name." };
  if (!isWebAddress(application.website)) return { ok: false, field: "website", message: "Enter your website, like brand.com." };
  if (!(BRAND_CATEGORIES as readonly string[]).includes(application.category)) return { ok: false, field: "category", message: "Pick a category." };
  if (application.tagline.length < 5) return { ok: false, field: "tagline", message: "Add a one-line description." };
  if (application.description.length < 10) return { ok: false, field: "description", message: "Tell players what they get." };
  if (!application.offers.length) return { ok: false, field: "offers", message: "Pick at least one thing members can get." };
  if (application.offers.includes("code") && !/^[A-Za-z0-9_-]{3,30}$/.test(application.couponCode)) return { ok: false, field: "couponCode", message: "Enter the discount code (letters, numbers, - or _)." };
  if (application.offers.includes("code") && application.couponLabel.length < 3) return { ok: false, field: "couponLabel", message: "Say what the code gets, like 20% off." };
  if (application.offers.includes("program") && !isWebAddress(application.programLink)) return { ok: false, field: "programLink", message: "Enter the link where players apply." };
  if (application.contactName.length < 2) return { ok: false, field: "contactName", message: "Enter your name." };
  if (!EMAIL_PATTERN.test(application.contactEmail)) return { ok: false, field: "contactEmail", message: "Enter a work email we can reach you at." };
  if (!application.confirmAuthorized) return { ok: false, field: "confirmAuthorized", message: "Confirm you can represent this brand." };
  if (!application.confirmPlayerRules) return { ok: false, field: "confirmPlayerRules", message: "Confirm the player rules." };

  if (!application.offers.includes("code")) { application.couponCode = ""; application.couponLabel = ""; }
  if (!application.offers.includes("program")) application.programLink = "";
  return { ok: true, application };
}
