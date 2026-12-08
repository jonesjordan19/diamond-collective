"use client";

import { useEffect, useState } from "react";

// Brand partner review on /admin. Approve puts a brand on Brand Deals; Take Down removes it.
// Every change takes two taps, and every change can be undone from the other list.

interface BrandApplicationRow {
  id: string;
  submittedAt: string;
  status: "Pending" | "Live" | "Rejected" | "Removed";
  reviewedAt: string;
  name: string;
  website: string;
  category: string;
  tagline: string;
  description: string;
  couponCode: string;
  couponLabel: string;
  programLink: string;
  directIntro: boolean;
  contactName: string;
  contactRole: string;
  contactEmail: string;
  instagram: string;
  notes: string;
}

type Decision = "approve" | "reject" | "remove";
type SecureCall = (action: string, data?: Record<string, unknown>) => Promise<{ brands: BrandApplicationRow[]; notice?: string }>;

const VIEWS = [
  { key: "Pending", label: "To review" },
  { key: "Live", label: "Live" },
  { key: "Closed", label: "Rejected / taken down" },
] as const;

const DECISION_COPY: Record<Decision, { button: string; confirm: string; done: string }> = {
  approve: { button: "Approve", confirm: "Put it on Brand Deals?", done: "is live. It shows on Brand Deals within about 2 minutes." },
  reject: { button: "Reject", confirm: "Reject this application? No email is sent.", done: "was rejected." },
  remove: { button: "Take Down", confirm: "Remove it from Brand Deals?", done: "was taken down." },
};

const shortDate = (value: string) => (value ? new Date(value).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "");

export default function AdminBrands({ secureCall }: { secureCall: SecureCall }) {
  const [brands, setBrands] = useState<BrandApplicationRow[] | null>(null);
  const [view, setView] = useState<(typeof VIEWS)[number]["key"]>("Pending");
  const [confirming, setConfirming] = useState<{ id: string; decision: Decision } | null>(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    let active = true;
    secureCall("listBrandApplications")
      .then((result) => { if (active) setBrands(result.brands); })
      .catch((error: Error) => { if (active) setNotice({ ok: false, text: error.message }); });
    return () => { active = false; };
  }, [secureCall]);

  const review = async (brand: BrandApplicationRow, decision: Decision) => {
    setSaving(true);
    setNotice(null);
    try {
      const result = await secureCall("reviewBrandApplication", { brandId: brand.id, decision });
      setBrands(result.brands);
      setNotice({ ok: true, text: `${brand.name} ${DECISION_COPY[decision].done}${result.notice ? ` ${result.notice}` : ""}` });
    } catch (error) {
      setNotice({ ok: false, text: (error as Error).message });
    }
    setSaving(false);
    setConfirming(null);
  };

  const counts = {
    Pending: brands?.filter((b) => b.status === "Pending").length ?? 0,
    Live: brands?.filter((b) => b.status === "Live").length ?? 0,
    Closed: brands?.filter((b) => b.status === "Rejected" || b.status === "Removed").length ?? 0,
  };
  const shown = (brands || []).filter((b) => (view === "Closed" ? b.status === "Rejected" || b.status === "Removed" : b.status === view));

  return (
    <section className="admin-section" aria-labelledby="admin-brands-title">
      <h2 id="admin-brands-title">Brand Partners</h2>
      <p className="promo-text">Applications from sluggercoin.com/brands/apply. Check the brand is real and the offer is fair before approving.</p>

      <div className="admin-tabs" role="group" aria-label="Filter brands">
        {VIEWS.map((item) => (
          <button key={item.key} type="button" aria-pressed={view === item.key} onClick={() => { setView(item.key); setConfirming(null); }}>
            {item.label} ({counts[item.key]})
          </button>
        ))}
      </div>

      {notice && <p className={notice.ok ? "admin-notice" : "admin-notice admin-notice-error"} role="status">{notice.text}</p>}
      {!brands && !notice && <p className="promo-text" role="status">Loading brands...</p>}
      {brands && shown.length === 0 && <p className="promo-text">{view === "Pending" ? "No applications waiting." : "None yet."}</p>}

      <ul className="admin-list">
        {shown.map((brand) => {
          const actions: Decision[] = brand.status === "Pending" ? ["approve", "reject"] : brand.status === "Live" ? ["remove"] : ["approve"];
          const isConfirming = confirming?.id === brand.id ? confirming.decision : null;
          return (
            <li key={brand.id} className="admin-brand">
              <div>
                <strong>{brand.name}</strong>
                <div>{brand.category} · applied {shortDate(brand.submittedAt)}{brand.reviewedAt ? ` · ${brand.status.toLowerCase()} ${shortDate(brand.reviewedAt)}` : ""}</div>
              </div>
              <p style={{ margin: 0 }}><em>{brand.tagline}</em><br />{brand.description}</p>
              <dl>
                <dt>Website</dt><dd><a href={brand.website} target="_blank" rel="noopener noreferrer">{brand.website.replace(/^https?:\/\//, "")}</a></dd>
                {brand.couponCode && (<><dt>Code</dt><dd>{brand.couponCode} · {brand.couponLabel}</dd></>)}
                {brand.programLink && (<><dt>Program</dt><dd><a href={brand.programLink} target="_blank" rel="noopener noreferrer">{brand.programLink.replace(/^https?:\/\//, "")}</a></dd></>)}
                <dt>Intros</dt><dd>{brand.directIntro ? "Yes, to the contact email" : "No"}</dd>
                <dt>Contact</dt><dd>{brand.contactName}{brand.contactRole ? `, ${brand.contactRole}` : ""}<br /><a href={`mailto:${brand.contactEmail}`}>{brand.contactEmail}</a></dd>
                {brand.instagram && (<><dt>Instagram</dt><dd><a href={`https://instagram.com/${encodeURIComponent(brand.instagram)}`} target="_blank" rel="noopener noreferrer">@{brand.instagram}</a></dd></>)}
                {brand.notes && (<><dt>Notes</dt><dd>{brand.notes}</dd></>)}
              </dl>

              {isConfirming ? (
                <>
                  <p className="promo-text" style={{ margin: 0 }}>{DECISION_COPY[isConfirming].confirm}</p>
                  <div className="admin-brand-actions">
                    <button type="button" className="promo-button promo-button-yes" disabled={saving} onClick={() => review(brand, isConfirming)}>{saving ? "Saving..." : `Yes, ${DECISION_COPY[isConfirming].button}`}</button>
                    <button type="button" className="promo-button" disabled={saving} onClick={() => setConfirming(null)}>Cancel</button>
                  </div>
                </>
              ) : (
                <div className="admin-brand-actions">
                  {actions.map((decision) => (
                    <button key={decision} type="button" className={decision === "approve" ? "promo-button promo-button-yes" : "promo-button"} style={actions.length === 1 ? { gridColumn: "1 / -1" } : undefined} disabled={saving} onClick={() => setConfirming({ id: brand.id, decision })}>
                      {DECISION_COPY[decision].button}
                    </button>
                  ))}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
