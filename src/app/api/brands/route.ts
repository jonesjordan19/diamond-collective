import { NextResponse } from "next/server";
import { callAppsScript } from "../../../lib/appsScript";
import type { LiveBrand } from "../../../lib/brandPartners";

// Approved brand partners for the Brand Deals tab. Public fields only: no contact details and no
// discount codes (members get codes through /api/secure). Cached for 2 minutes, so a brand you
// approve shows up within about 2 minutes.
export const revalidate = 120;

const clean = (value: unknown, max: number) => (typeof value === "string" ? value.slice(0, max) : "");
const webOnly = (value: unknown) => {
  const link = clean(value, 300);
  return /^https?:\/\//i.test(link) ? link : "";
};

export async function GET() {
  const result = await callAppsScript({ action: "listLiveBrands" });
  const rows = result && result.status === "success" && Array.isArray(result.brands) ? (result.brands as Record<string, unknown>[]) : [];

  // Copy only the fields the page shows, in case the script ever returns more.
  const brands: LiveBrand[] = rows
    .map((row) => ({
      id: clean(row.id, 40),
      name: clean(row.name, 60),
      category: clean(row.category, 40),
      tagline: clean(row.tagline, 70),
      description: clean(row.description, 240),
      website: webOnly(row.website),
      programLink: webOnly(row.programLink),
      hasCode: row.hasCode === true,
      couponLabel: clean(row.couponLabel, 30),
      directIntro: row.directIntro === true,
    }))
    .filter((brand) => brand.id && brand.name && brand.website);

  return NextResponse.json({ brands });
}
