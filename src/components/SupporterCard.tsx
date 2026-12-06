// Opinion Wall — Supporter Pass / Pro cards.
// Rendered ONLY when SHOW_PAID_SURFACES is true (see lib/payments).
// During the free launch period (1–3 months) the switch stays false and
// this component renders nothing — no checkout, no charge.
// When the owner turns payments on, each card links out to its Stripe
// Payment Link from env; a missing link shows an honest "coming soon"
// instead of a dead button.

"use client";

import { SHOW_PAID_SURFACES, STRIPE_LINKS, PRICES, hasStripeLink } from "@/lib/payments";

function PayButton({ link, label }: { link: string; label: string }) {
  if (!hasStripeLink(link)) {
    return (
      <span
        style={{
          display: "inline-block", padding: "10px 18px", borderRadius: 8,
          background: "#e5e7eb", color: "#6b7280", fontWeight: 700, fontSize: 14,
        }}
      >
        Coming soon
      </span>
    );
  }
  return (
    <a
      href={link}
      target="_blank"
      rel="noopener noreferrer"
      style={{
        display: "inline-block", padding: "10px 18px", borderRadius: 8,
        background: "#111827", color: "#fff", fontWeight: 700, fontSize: 14,
        textDecoration: "none",
      }}
    >
      {label}
    </a>
  );
}

export default function SupporterCard() {
  if (!SHOW_PAID_SURFACES) return null;
  return (
    <section style={{ marginTop: 24 }}>
      <h2 style={{ color: "#10233f" }}>★ Supporter Pass &amp; Pro</h2>
      <p style={{ color: "#6b7280", fontSize: 14 }}>
        Support the site and unlock Pro tools. Contribution itself is always free — paying is optional.
      </p>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 12 }}>
        <div style={{ background: "#fff", border: "1px solid #e5e7eb", borderRadius: 12, padding: 16 }}>
          <h3 style={{ margin: "0 0 6px" }}>Supporter Pass</h3>
          <p style={{ margin: "0 0 12px", fontSize: 14, color: "#374151" }}>
            {PRICES.supporterMonthly} · ad-free + supporter badge
          </p>
          <PayButton link={STRIPE_LINKS.supporterMonthly} label={`Subscribe ${PRICES.supporterMonthly}`} />
        </div>
        <div style={{ background: "#fff", border: "1px solid #e5e7eb", borderRadius: 12, padding: 16 }}>
          <h3 style={{ margin: "0 0 6px" }}>Supporter Pass (yearly)</h3>
          <p style={{ margin: "0 0 12px", fontSize: 14, color: "#374151" }}>
            {PRICES.supporterYearly} · ad-free + supporter badge
          </p>
          <PayButton link={STRIPE_LINKS.supporterYearly} label={`Subscribe ${PRICES.supporterYearly}`} />
        </div>
        <div style={{ background: "#fff", border: "1px solid #e5e7eb", borderRadius: 12, padding: 16 }}>
          <h3 style={{ margin: "0 0 6px" }}>Pro</h3>
          <p style={{ margin: "0 0 12px", fontSize: 14, color: "#374151" }}>
            {PRICES.proMonthly} · support-rate trends, radar history, CSV export
          </p>
          <PayButton link={STRIPE_LINKS.proMonthly} label={`Subscribe ${PRICES.proMonthly}`} />
        </div>
      </div>
      <p style={{ fontSize: 13, color: "#6b7280" }}>
        Or earn Pro with points instead: 100 points = 30 days of Pro, no payment. See your profile to redeem.
      </p>
    </section>
  );
}
