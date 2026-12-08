"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { BRAND_CATEGORIES, BRAND_OFFERS, LIMITS, checkBrandApplication, type BrandApplication, type BrandOffer } from "../lib/brandPartners";

const EMPTY: BrandApplication = {
  brandName: "", website: "", category: "", tagline: "", description: "", offers: [],
  couponCode: "", couponLabel: "", programLink: "", contactName: "", contactRole: "", contactEmail: "",
  instagram: "", notes: "", confirmAuthorized: false, confirmPlayerRules: false,
};

type TextField = Exclude<keyof BrandApplication, "offers" | "confirmAuthorized" | "confirmPlayerRules">;

export default function BrandApplyForm() {
  const [form, setForm] = useState<BrandApplication>(EMPTY);
  const [error, setError] = useState<{ field?: string; message: string } | null>(null);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [trap, setTrap] = useState("");
  const openedAt = useRef(0);

  useEffect(() => { openedAt.current = Date.now(); }, []);

  // Moves the screen to the first field that needs fixing.
  useEffect(() => {
    if (!error?.field) return;
    const el = document.getElementById(`brand-${error.field}`);
    if (el) { el.scrollIntoView({ behavior: "smooth", block: "center" }); if ("focus" in el) (el as HTMLElement).focus({ preventScroll: true }); }
  }, [error]);

  const set = (field: TextField, value: string) => setForm((prev) => ({ ...prev, [field]: value }));
  const toggleOffer = (offer: BrandOffer) =>
    setForm((prev) => ({ ...prev, offers: prev.offers.includes(offer) ? prev.offers.filter((item) => item !== offer) : [...prev.offers, offer] }));

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const checked = checkBrandApplication(form as unknown as Record<string, unknown>);
    if ("message" in checked) { setError({ field: checked.field, message: checked.message }); return; }
    setError(null);
    setSending(true);
    try {
      const response = await fetch("/api/brand-apply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ application: checked.application, openedAt: openedAt.current, website2: trap }),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok || result?.status !== "success") {
        setError({ field: result?.field, message: result?.message || "Your application didn't go through. Try again in a moment." });
      } else {
        setSent(true);
        window.scrollTo({ top: 0 });
      }
    } catch {
      setError({ message: "Your application didn't go through. Check your connection and try again." });
    }
    setSending(false);
  };

  if (sent) {
    return (
      <main className="promo-page brand-apply">
        <p className="promo-brand">The Diamond Collective</p>
        <h1>Application sent</h1>
        <p className="promo-text">Thanks. Jordan reviews every brand before it goes live and will reply to {form.contactEmail}.</p>
        <p className="promo-note">Questions in the meantime? Email <a href="mailto:jordan@diamondcollective.net">jordan@diamondcollective.net</a>.</p>
        <Link href="/" className="promo-button">Back to The Diamond Collective</Link>
      </main>
    );
  }

  const fieldError = (field: string) => (error?.field === field ? <p className="brand-field-error" role="alert">{error.message}</p> : null);
  const invalid = (field: string) => (error?.field === field ? true : undefined);
  const counter = (value: string, max: number) => <span className="brand-count">{value.length}/{max}</span>;

  return (
    <main className="promo-page brand-apply">
      <p className="promo-brand">The Diamond Collective</p>
      <h1>Become a Brand Partner</h1>
      <p className="promo-text">Put your offer in front of college baseball players. Tell us what members get, and Jordan reviews every brand before it goes live.</p>

      <form onSubmit={submit} noValidate>
        {/* Hidden from people. Bots that fill it are ignored. */}
        <div className="brand-trap" aria-hidden="true">
          <label htmlFor="brand-website2">Leave this empty</label>
          <input id="brand-website2" tabIndex={-1} autoComplete="off" value={trap} onChange={(e) => setTrap(e.target.value)} />
        </div>

        <fieldset className="brand-fieldset">
          <legend>Your brand</legend>

          <label className="brand-label" htmlFor="brand-brandName">Brand name</label>
          <input id="brand-brandName" className="brand-input" value={form.brandName} maxLength={LIMITS.brandName} autoComplete="organization" aria-invalid={invalid("brandName")} onChange={(e) => set("brandName", e.target.value)} />
          {fieldError("brandName")}

          <label className="brand-label" htmlFor="brand-website">Website</label>
          <input id="brand-website" className="brand-input" type="url" inputMode="url" autoCapitalize="none" placeholder="brand.com" value={form.website} maxLength={LIMITS.website} aria-invalid={invalid("website")} onChange={(e) => set("website", e.target.value)} />
          {fieldError("website")}

          <label className="brand-label" htmlFor="brand-category">Category</label>
          <select id="brand-category" className="brand-input" value={form.category} aria-invalid={invalid("category")} onChange={(e) => set("category", e.target.value)}>
            <option value="">Pick one</option>
            {BRAND_CATEGORIES.map((category) => <option key={category} value={category}>{category}</option>)}
          </select>
          {fieldError("category")}

          <label className="brand-label" htmlFor="brand-tagline">One-line description {counter(form.tagline, LIMITS.tagline)}</label>
          <input id="brand-tagline" className="brand-input" placeholder="Handcrafted custom leather gloves" value={form.tagline} maxLength={LIMITS.tagline} aria-invalid={invalid("tagline")} onChange={(e) => set("tagline", e.target.value)} />
          {fieldError("tagline")}

          <label className="brand-label" htmlFor="brand-description">What do players get? {counter(form.description, LIMITS.description)}</label>
          <textarea id="brand-description" className="brand-input" rows={3} placeholder="20% off any glove, plus a shot at our ambassador team." value={form.description} maxLength={LIMITS.description} aria-invalid={invalid("description")} onChange={(e) => set("description", e.target.value)} />
          {fieldError("description")}
        </fieldset>

        <fieldset className="brand-fieldset" id="brand-offers" tabIndex={-1}>
          <legend>What can members get?</legend>
          <p className="brand-help">Pick all that apply.</p>
          {BRAND_OFFERS.map((offer) => (
            <label key={offer.value} className="brand-check">
              <input type="checkbox" checked={form.offers.includes(offer.value)} onChange={() => toggleOffer(offer.value)} />
              <span><strong>{offer.label}</strong><small>{offer.hint}</small></span>
            </label>
          ))}
          {fieldError("offers")}

          {form.offers.includes("code") && (
            <div className="brand-sub">
              <label className="brand-label" htmlFor="brand-couponCode">Discount code</label>
              <input id="brand-couponCode" className="brand-input brand-mono" autoCapitalize="characters" autoCorrect="off" spellCheck={false} placeholder="DIAMONDCOLLECTIVE" value={form.couponCode} maxLength={LIMITS.couponCode} aria-invalid={invalid("couponCode")} onChange={(e) => set("couponCode", e.target.value)} />
              {fieldError("couponCode")}
              <label className="brand-label" htmlFor="brand-couponLabel">What it gets them</label>
              <input id="brand-couponLabel" className="brand-input" placeholder="20% off" value={form.couponLabel} maxLength={LIMITS.couponLabel} aria-invalid={invalid("couponLabel")} onChange={(e) => set("couponLabel", e.target.value)} />
              {fieldError("couponLabel")}
            </div>
          )}

          {form.offers.includes("program") && (
            <div className="brand-sub">
              <label className="brand-label" htmlFor="brand-programLink">Program sign-up link</label>
              <input id="brand-programLink" className="brand-input" type="url" inputMode="url" autoCapitalize="none" placeholder="brand.com/ambassadors" value={form.programLink} maxLength={LIMITS.programLink} aria-invalid={invalid("programLink")} onChange={(e) => set("programLink", e.target.value)} />
              {fieldError("programLink")}
            </div>
          )}
        </fieldset>

        <fieldset className="brand-fieldset">
          <legend>Your contact info</legend>
          <p className="brand-help">Not shown on the site. We use it to reply to you{form.offers.includes("intro") ? ", and direct intros are emailed here" : ""}.</p>

          <label className="brand-label" htmlFor="brand-contactName">Your name</label>
          <input id="brand-contactName" className="brand-input" autoComplete="name" value={form.contactName} maxLength={LIMITS.contactName} aria-invalid={invalid("contactName")} onChange={(e) => set("contactName", e.target.value)} />
          {fieldError("contactName")}

          <label className="brand-label" htmlFor="brand-contactRole">Your role <span className="brand-optional">Optional</span></label>
          <input id="brand-contactRole" className="brand-input" autoComplete="organization-title" placeholder="Athlete partnerships" value={form.contactRole} maxLength={LIMITS.contactRole} onChange={(e) => set("contactRole", e.target.value)} />

          <label className="brand-label" htmlFor="brand-contactEmail">Work email</label>
          <input id="brand-contactEmail" className="brand-input" type="email" inputMode="email" autoCapitalize="none" autoComplete="email" value={form.contactEmail} maxLength={LIMITS.contactEmail} aria-invalid={invalid("contactEmail")} onChange={(e) => set("contactEmail", e.target.value)} />
          {fieldError("contactEmail")}

          <label className="brand-label" htmlFor="brand-instagram">Brand Instagram <span className="brand-optional">Optional</span></label>
          <input id="brand-instagram" className="brand-input" autoCapitalize="none" autoCorrect="off" placeholder="@yourbrand" value={form.instagram} maxLength={LIMITS.instagram} onChange={(e) => set("instagram", e.target.value)} />

          <label className="brand-label" htmlFor="brand-notes">Anything else? <span className="brand-optional">Optional</span></label>
          <textarea id="brand-notes" className="brand-input" rows={3} value={form.notes} maxLength={LIMITS.notes} onChange={(e) => set("notes", e.target.value)} />
        </fieldset>

        <fieldset className="brand-fieldset">
          <legend>Confirm</legend>
          <label className="brand-check" id="brand-confirmAuthorized" tabIndex={-1}>
            <input type="checkbox" checked={form.confirmAuthorized} onChange={(e) => setForm((prev) => ({ ...prev, confirmAuthorized: e.target.checked }))} />
            <span>I&apos;m allowed to represent this brand and make this offer.</span>
          </label>
          {fieldError("confirmAuthorized")}
          <label className="brand-check" id="brand-confirmPlayerRules" tabIndex={-1}>
            <input type="checkbox" checked={form.confirmPlayerRules} onChange={(e) => setForm((prev) => ({ ...prev, confirmPlayerRules: e.target.checked }))} />
            <span>Our offer is for current college players 18 or older, isn&apos;t tied to where a player enrolls or transfers, and we won&apos;t contact anyone under 18.</span>
          </label>
          {fieldError("confirmPlayerRules")}
          <p className="brand-help">By applying you agree to our <Link href="/terms">Terms of Use</Link> and <Link href="/privacy">Privacy Policy</Link>.</p>
        </fieldset>

        {error && !error.field && <p className="admin-notice admin-notice-error" role="alert">{error.message}</p>}
        {error?.field && <p className="brand-summary-error" role="status">{error.message}</p>}

        <button type="submit" className="promo-button promo-button-yes" disabled={sending}>{sending ? "Sending..." : "Send Application"}</button>
        <p className="promo-note brand-after">Applying doesn&apos;t list you yet. Your brand goes live on Brand Deals after it&apos;s approved.</p>
      </form>
    </main>
  );
}
