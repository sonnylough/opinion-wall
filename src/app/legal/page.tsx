// Opinion Wall — Legal page: Terms of Use / Legal Notice, 7 clauses
// (Li, 2026-12-05, professionally paraphrased, English first; the other
// 17 languages follow the same 7-clause structure via the points/legal
// copy in the full Muse build — this static MVP ships the English text
// and the Chinese text; remaining languages are a Supabase content TODO).

export default function LegalPage() {
  return (
    <div style={{ maxWidth: 800, margin: "0 auto", padding: "24px 16px" }}>
      <h1 style={{ color: "#10233f" }}>Terms of Use / Legal Notice</h1>
      <ol style={{ lineHeight: 1.7 }}>
        <li><b>Views belong to the speaker.</b> Except for content that cites an official source, nothing on this platform constitutes a verified factual statement. Opinions are those of their individual authors only.</li>
        <li><b>No donations, no funding.</b> This platform accepts no donations or funding of any kind, in order to remain neutral and independent.</li>
        <li><b>No per-post verification.</b> The platform does not verify user posts one by one and makes no guarantee of truthfulness or whether a post is defamatory. Readers should open cited sources and judge for themselves.</li>
        <li><b>Ads and external links are third-party.</b> Page ads and external links belong to third parties; advertisers and target sites are responsible for them. The platform does not endorse them and takes no responsibility for them.</li>
        <li><b>No political advertising.</b> To remain neutral, this platform does not accept or play any political advertising, including campaign, advocacy or promotional ads from candidates, parties or political organizations.</li>
        <li><b>No illegal use.</b> No harassment, vote-brushing, impersonation or illegal use. The platform may, under its community rules, intercept content, mute devices and revoke accounts.</li>
        <li><b>U.S. law applies.</b> This platform is operated in the United States and U.S. law applies. Using this site means agreeing to all of these terms; revisions take effect on publication.</li>
      </ol>
      <h2 style={{ color: "#10233f", marginTop: 32 }}>How moderation works</h2>
      <ol style={{ lineHeight: 1.7 }}>
        <li><b>Three layers:</b> AI screening first, community review second (reports, questions, +1 endorsements). The vast majority of cases are settled by these two layers.</li>
        <li><b>AI attitude:</b> not overly sensitive — it encourages truth-telling, speaks gently, and never blocks a post for its political viewpoint.</li>
        <li><b>Subjective evaluation needs no evidence:</b> gentle, subjective remarks such as calling someone “a joke” or “a clown” pass directly.</li>
        <li><b>Serious accusations need evidence:</b> accusations such as lying, or about someone&apos;s sexual life, are judged by evidence. With a source, the post passes with a label; without one, the author is gently asked to add a source and may resubmit. No violation strike is recorded for this.</li>
        <li><b>Personal attacks are always blocked:</b> pure venting insults are blocked; the AI gently suggests rewriting them as factual criticism. First offense is a warning strike only; 3 strikes mute or revoke; severe threats (direct kill/death threats) are revoked and muted on the first offense.</li>
        <li><b>Rare final calls:</b> the site owner decides the rare cases that need a final call. No part-time reviewers are hired; that is reconsidered when volume grows.</li>
        <li><b>No automatic bans:</b> AI and the community never ban anyone directly. Mutes and revocations follow only the published strike rules.</li>
      </ol>
      <h2 style={{ color: "#10233f", marginTop: 32 }}>Posting rules (summary)</h2>
      <ol style={{ lineHeight: 1.7 }}>
        <li>Threats, hate and personal attacks are always blocked; 3 violations and the device is muted — logged-in accounts are revoked at 3 strikes, severe cases on the first offense.</li>
        <li>Serious allegations are judged by evidence, not keywords.</li>
        <li>Sources must be official institutions or official media / wire services in the original.</li>
        <li>Follow-ups and challenges must state their basis and pass the same checks.</li>
        <li>Anonymous posting is allowed; anonymity does not exempt anyone.</li>
      </ol>
      <p style={{ background: "#f3f4f6", borderRadius: 8, padding: 14, fontSize: 14, lineHeight: 1.55, color: "#374151" }}>
        One gentle note: if you are connecting from a place where freedom of speech is restricted, we neither recommend nor encourage taking part — please put your own safety first. You are always very welcome just to read.
      </p>
    </div>
  );
}
