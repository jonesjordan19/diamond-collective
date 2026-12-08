import { NextResponse } from "next/server";
import { callAppsScript } from "../../../lib/appsScript";
import { checkBrandApplication } from "../../../lib/brandPartners";

// Brand applications come from people who aren't signed in, so this route guards against spam:
// a hidden field people never fill, a minimum time on the form, and a per-connection limit.
// Apps Script also limits repeat applications from the same email or website.
const MIN_FORM_MS = 4000;
const WINDOW_MS = 60 * 60 * 1000;
const MAX_PER_WINDOW = 5;
const recent = new Map<string, number[]>();

function tooMany(key: string) {
  const now = Date.now();
  const times = (recent.get(key) || []).filter((time) => now - time < WINDOW_MS);
  times.push(now);
  recent.set(key, times);
  if (recent.size > 2000) recent.clear();
  return times.length > MAX_PER_WINDOW;
}

const fail = (message: string, status: number, field?: string) => NextResponse.json({ status: "error", message, field }, { status });

export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return fail("Invalid request.", 400);
  }

  // Bots fill the hidden field or submit instantly. Answer as if it worked so they don't retry.
  const openedAt = Number(body.openedAt);
  if (body.website2 || !openedAt || Date.now() - openedAt < MIN_FORM_MS) return NextResponse.json({ status: "success" });

  const ip = (request.headers.get("x-forwarded-for") || "").split(",")[0].trim() || "unknown";
  if (tooMany(ip)) return fail("Too many applications from this connection. Try again in an hour.", 429);

  const checked = checkBrandApplication((body.application as Record<string, unknown>) || {});
  if ("message" in checked) return fail(checked.message, 400, checked.field);

  const result = await callAppsScript({ action: "submitBrandApplication", application: checked.application });
  if (!result) return fail("Your application didn't go through. Try again in a moment.", 502);
  if (result.status !== "success") return fail(String(result.message || "Your application didn't go through. Try again in a moment."), 400);
  return NextResponse.json({ status: "success" });
}
