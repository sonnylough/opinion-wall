// Opinion Wall — Legal & Rules page (Muse v74, verbatim).
// 8 sections, all prose paragraphs — the previous deploy build wrongly
// condensed this into numbered lists. The English text below is copied
// exactly from the Muse version; other interface languages fall back
// to English here until their translations are added (documented
// EN-fallback rule for newly added copy).
// The safety note at the top is translated (helpIpNote) — the page is a
// client component so it can follow the selected interface language.
"use client";

import { useApp } from "@/lib/store";

const SECTIONS: { title: string; body: string[] }[] = [
  {
    title: "Platform rules",
    body: [
      "Voting here takes more than a tap: each person gets one core stance per figure, and it only counts when it's written out as a reason of at least 10 characters — a bare thumbs-up with nothing behind it counts for nothing. You can also endorse other people's reasons (endorsements count as votes) or challenge them in a follow-up that states its basis.",
      "Your pick and your prose have to agree: tick “positive” and the reason must make the positive case; tick “negative” and it must make the negative case. Posts whose stance and text point in opposite directions are treated as non-compliant.",
      "Changed your mind? Logged-in users can edit their own stance post whenever they like — reword it, swap the source, or flip it from positive to negative and back — without deleting anything; the post keeps its endorsements and follow-ups.",
      "Endorsements are rationed for guests: visitors who aren't logged in may endorse at most 3 times a day; signing in lifts the cap.",
      "Grades follow the positive share (S ≥90% · A ≥75% · B ≥60% · C ≥45% · D ≥30% · E <30%); the heat score is (positive votes − negative votes) × 10, so enough negatives drag it below zero and down the ranking.",
      "Nobody is forced to log in — anonymous posting works fine. What an account adds is recognition of your stances across devices, ad-free posting, and a higher length limit (anonymous 280 / logged in 1,000 / member 4,000 characters).",
      "Figure nominations are free — forever. Any registered user may nominate new political figures and international-organization heads to co-build the global roster, and nominating never costs money or points. Every nomination must clear two gates: the person needs their own Wikipedia entry, and an AI authenticity review must confirm they are a real public political figure. To keep the roster clean, new contributors may nominate at most 3 figures a day; after 5 approved nominations you become a Certified Contributor and the daily cap is lifted. Approved nominations, completed Public-domain portraits and well-liked reasons earn contribution points, redeemable for Pro analytics — contributing and paying are kept strictly separate, and money only ever buys reader features (Pro analytics, member ad-free perks), never the right to contribute.",
      "Directory scope: Only politicians who currently hold public office are listed in the directory. Deceased politicians, and former politicians who no longer hold public office, are not listed.",
    ],
  },
  {
    title: "Community rules",
    body: [
      "Threats, hate and personal attacks are always blocked, with no exceptions. Three violations mute the device; logged-in accounts are revoked at 3 strikes with their associated devices muted; severe cases (direct kill/death threats) are revoked and muted on the first offense.",
      "Serious allegations (rape, bribery, murder…) are judged by evidence, not keywords: attach a court ruling / official decision to state them as fact, or an official-media report written as attribution (“reportedly”, “accused of”, “suspected of”); without a qualifying source they are not published.",
      "Verified Source Requirement: any post alleging criminal conduct, corruption, or serious misconduct must include a verifiable link from a verified authoritative source — self-media, personal blogs, and social-media posts are strictly prohibited as sources. Accepted sources are the official domains of national governments, parliaments, and judicial bodies; the official websites of international organizations; and established, properly credentialed registered news organizations (e.g., Reuters, AP, AFP, BBC, Bloomberg). Prohibited sources include social platforms, video sites, personal blogs, and self-media accounts of any kind. Posts citing non-verified domains are automatically blocked by the system and cannot be published.",
      "Tags are public speech as well and play by the same rules: a tag carrying insults or abuse may not be proposed — trying counts as a violation and is blocked on the spot.",
      "Follow-ups and challenges must state their basis and pass the same checks; anonymous posts are moderated the same way.",
    ],
  },
  {
    title: "How moderation works",
    body: [
      "Moderation here has three layers, and the first two settle the vast majority of cases. Layer one is AI screening: every reason, follow-up, tag and figure nomination passes an automated screen before it is published, and clear violations (threats, hate, personal attacks, and the like) are blocked on the spot. Layer two is community review: any user can challenge a reason in a follow-up that states its basis, add a +1 endorsement to a reason they agree with, or report a post they believe breaks the rules — challenges and endorsements are public record, so claims that hold up rise and claims that don't get answered in the open; reports are not public and never affect a post or its votes, they simply send the post to the site owner for review.",
      "First, the AI's attitude: it is told not to be overly sensitive, to encourage people to say what they really think, and to stay gentle at all times. It never blocks anyone for holding a different political viewpoint — what gets stopped is never an opinion; it is name-calling, and accusations made without evidence.",
      "Words like “joke” and “clown” count as relatively gentle speech — subjective evaluation and political criticism, not factual allegations. “X is a complete joke” or “X is a clown” needs no evidence: the AI lets it straight through; it is not a personal attack and not defamation. The AI may gently encourage adding a basis (which policy or action makes him a joke), but that is encouragement only, never a requirement — no basis, still published.",
      "Allegations like “lying” or “fabricating” are Tier B (evidence-required): they assert a checkable fact, so they need evidence — but they are never banned outright and never add a strike. With a news or official source (official-media reports must be phrased as attribution), the post is published with the source labeled on it; without one, the AI gently asks you to add a news or official source first, and you can resubmit once you do. Example: “X says Elizabeth Warren lied about being Native American” — attach a report link and it goes through with the source shown; attach nothing and you get a gentle prompt, not a violation. The same goes for “X is a bitch”: that is not mere name-calling — it actually accuses someone of a promiscuous sex life, so it is handled as Tier B too. The AI gently follows that thread and asks what the evidence is: with a source it is published and labeled; with no evidence it doesn't go through yet, and you can resubmit with evidence — never a Tier A blanket ban.",
      "Pure venting and abuse are Tier A (personal attacks), and they have nothing to do with viewpoint: slurs, racial abuse and threats are always blocked, with no exceptions — not because of any political view, but because they are name-calling. The AI gently suggests rewriting the insult as concrete, factual criticism — “I disagree with her approach on policy X, because…” — and you can resubmit. A first block is only a warning, never a ban; three accumulated hard violations mute the device and revoke the account; a severe personal threat (a direct kill / death threat) revokes the account and mutes the device on the first offense.",
      "Only the rare case the first two layers can't settle — one that needs a final call — reaches layer three: the site owner personally reviews it and makes the decision. All human review is currently done by the site owner personally; there are no staff or part-time moderators. If volume grows in the future, part-time moderators may be added — not for now.",
      "Neither AI screening nor community review can ban anyone directly. Mutes and account revocations follow only the published strike rules in the community rules above (three hard violations, or a single direct kill / death threat). Anything outside those rules is decided by the site owner's own human review — never by an automatic ban.",
    ],
  },
  {
    title: "Advertising policy",
    body: [
      "Users who don't qualify for ad-free posting watch a short ad before posting a reason or follow-up (currently a placeholder slot; a real ad network will play here once connected). Any one of these qualifies: (1) being logged in; (2) high reputation (Gold reviewer — enough quality-based XP, no violations, several endorsed source-backed reasons); (3) paid membership (Supporter Pass); (4) the platform whitelist.",
      "Ads never influence rankings, grades, tags or moderation outcomes. Ad content is provided by the ad network, does not represent the platform's views, and the platform is not responsible for it.",
    ],
  },
  {
    title: "Privacy policy",
    body: [
      "What we store: your account email, your password as a salted hash (never in plain text), your display name, the content and votes you post, and a device identifier kept in your browser (used to prevent repeat voting, enforce mutes, and determine ad-free eligibility).",
      "Your posts, display name and votes are public. Your email is not public; we do not sell your personal information and do not share account information with third parties except as required by law.",
      "Logging out does not delete published content. If an account is revoked it can no longer log in; its past posts are handled under the community rules.",
    ],
  },
  {
    title: "Terms of use / legal notice",
    body: [
      "Views expressed on this platform are those of the individual contributors who posted them and do not reflect the position of the platform. Except where content is accompanied by a citation to an official source, no material published here constitutes a verified statement of fact.",
      "In order to preserve its neutrality and independence, the platform does not solicit or accept donations, grants, sponsorships or funding of any kind.",
      "The platform does not verify, endorse or warrant the accuracy of user submissions. Each post represents solely the assertion of its author; the platform does not review every post individually and makes no representation as to whether any given post is or is not defamatory. Where a post cites a source, readers are encouraged to consult the original material and form their own judgment.",
      "Advertising displayed on this site and links leading to external websites are provided by third parties. The content of such advertising and of the destination sites is the sole responsibility of the respective advertiser or site operator; it does not reflect the views of this platform, and the platform accepts no liability for it.",
      "To safeguard its neutrality, the platform does not accept or carry political advertising of any kind, including campaign, advocacy or promotional material on behalf of any candidate, party, political organization or cause.",
      "Users may not use this platform for unlawful purposes, harassment, manipulation of votes or results, or impersonation of any person. In accordance with the community rules set out on this page, the platform may remove or block content, restrict or mute devices, and suspend or revoke accounts.",
      "This platform is operated in the United States and is governed by the laws of the United States. By using this site you agree to all of the provisions set out on this page; any amendment to these provisions takes effect upon publication on this page.",
    ],
  },
  {
    title: "Funding, Independence & Anti-Corruption Policy",
    body: [
      "Zero Donations & Zero Political Sponsorships: We refuse donations, funding or political sponsorships from any individual, political party, government body, PAC or lobbying group, and we run no tipping or donation channel of any kind.",
      "No Paid Manipulation: Every figure's scores, style tags, hexagon radar data and opinion ordering are generated 100% from real user submissions and a public, transparent automated formula. Nobody can pay to change a score, remove negative opinions, or pin positive ones.",
      "Transparent Commercial Funding: Server, domain and AI-moderation costs are covered entirely by automated programmatic advertising and standardized commercial software features. Advertisers have no say over platform rules or user content.",
    ],
  },
  {
    title: "Section 230 disclaimer",
    body: [
      "Disclaimer: All opinions expressed here are solely those of their individual authors and do not represent the views of this platform. This site is an interactive computer service; user-generated content is provided under the protection of Section 230 of the U.S. Communications Decency Act. Nothing here is a verified factual claim unless accompanied by a cited official source.",
      "This site is an interactive computer service; user-generated content is provided under the protection of Section 230 of the U.S. Communications Decency Act: content posted by users is the responsibility of those users, and the platform, as a service provider, is not liable as the publisher of third-party content.",
    ],
  },
];

const cardStyle: React.CSSProperties = {
  background: "#fff",
  border: "1px solid #e5e7eb",
  borderRadius: 12,
  padding: 20,
  marginBottom: 16,
};

const pStyle: React.CSSProperties = {
  margin: "10px 0 0",
  fontSize: 14,
  lineHeight: 1.7,
  color: "#4b5563",
};

export default function LegalPage() {
  const { t } = useApp();
  return (
    <div style={{ maxWidth: 800, margin: "0 auto", padding: "24px 16px" }}>
      <h1
        className="ow-serif"
        style={{ fontSize: 24, fontWeight: 800, color: "#10233f", margin: "0 0 12px" }}
      >
        Legal &amp; Rules
      </h1>
      <p style={{ background: "#f3f4f6", borderRadius: 8, padding: 14, fontSize: 14, lineHeight: 1.55, color: "#374151", margin: "0 0 16px" }}>
        {t("helpIpNote")}
      </p>
      {SECTIONS.map((s) => (
        <section key={s.title} style={cardStyle}>
          <h2 style={{ margin: 0, fontSize: 16, fontWeight: 800, color: "#111827" }}>{s.title}</h2>
          {s.body.map((para, i) => (
            <p key={i} style={pStyle}>{para}</p>
          ))}
        </section>
      ))}
    </div>
  );
}
