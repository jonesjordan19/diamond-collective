// Server-only helper for routes that call Apps Script without a signed-in wallet.
// The shared secret is added here, last, so nothing from the browser can replace it.
export const APPS_SCRIPT_URL =
  process.env.APPS_SCRIPT_URL ||
  "https://script.google.com/macros/s/AKfycbwe5YJxF93X4fJXpODhAGbJQ-1Xs3FiRHuLC2umjkGLGtsJTqj4VjO-0Ai0_hBqZMojdw/exec";

export async function callAppsScript(payload: Record<string, unknown>): Promise<Record<string, unknown> | null> {
  const secret = process.env.APPS_SCRIPT_SECRET;
  if (!secret) return null;
  try {
    const response = await fetch(APPS_SCRIPT_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ ...payload, secret }),
      redirect: "follow",
      cache: "no-store",
    });
    return (await response.json()) as Record<string, unknown>;
  } catch (error) {
    console.error("Apps Script request failed", error);
    return null;
  }
}
