// Opinion Wall — payments (Stripe Payment Links) + paid-surface switch.
//
// Free period: registration is free and the site collects no money for
// the first 1–3 months while it gathers users and data. Paid surfaces
// stay HIDDEN until the owner turns them on:
//   SHOW_PAID_SURFACES = false  (Header Supporter Pass button,
//   Support-rate trends block, Stripe checkout links).
//
// To start charging (owner decision only): create the Payment Links in
// Stripe Live, paste them into Cloudflare Pages -> Settings ->
// Environment variables (Production AND Preview), and flip the switch
// below to true. No code change, no redeploy of secrets.
//
// Points-for-Pro (100 points = 30 days Pro) is separate from paid Pro
// and never costs money — see supabase redeem_pro().

export const SHOW_PAID_SURFACES = false;

export const STRIPE_LINKS = {
  supporterMonthly: process.env.NEXT_PUBLIC_STRIPE_SUPPORTER_MONTHLY_LINK || "",
  supporterYearly: process.env.NEXT_PUBLIC_STRIPE_SUPPORTER_YEARLY_LINK || "",
  proMonthly: process.env.NEXT_PUBLIC_STRIPE_PRO_MONTHLY_LINK || "",
} as const;

export const PRICES = {
  supporterMonthly: "$2.99/month",
  supporterYearly: "$19/year",
  proMonthly: "$4.99/month",
} as const;

/** True only when the paid surfaces are on AND the link is configured. */
export function hasStripeLink(link: string): boolean {
  return SHOW_PAID_SURFACES && link.length > 0;
}
