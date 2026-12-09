// Opinion Wall — level badge images (Li, 2026-12-07; 6-tier ranks, Li 2026-12-09).
// Ranks (same thresholds as /points): Novice 0-49, Bronze 50-199,
// Silver 200-499, Gold 500-999, Platinum 1000-1999, Diamond 2000+.
// Star badges (Li, 2026-12-07; 金星 = Gold, 银星 = Silver, 铜星 = Bronze):
//   50-199 points   -> Bronze Star member (/levels/bronze-star-member.png)
//   200-499 points  -> Silver Star member (/levels/silver-star-member.png)
//   500-999 points  -> Gold Star member   (/levels/gold-star-member.png)
// Novice / Platinum / Diamond badges (Li, 2026-12-09, diamond.zip):
//   0-49 points     -> Novice member   (/levels/novice-member.png)
//   1000-1999 points -> Platinum member (/levels/platinum-member.png)
//   2000+ points    -> Diamond member  (/levels/diamond-member.png)
// All six files are 256px PNG, optimized (Li: same resolution as the
// three stars + compressed). The images carry the English level text
// baked in; the level NAME in the current UI language is always shown
// as text next to the badge, so the image itself is decorative (alt="").

export function levelBadgeSrc(points: number): string {
  if (points >= 2000) return "/levels/diamond-member.png";
  if (points >= 1000) return "/levels/platinum-member.png";
  if (points >= 500) return "/levels/gold-star-member.png";
  if (points >= 200) return "/levels/silver-star-member.png";
  if (points >= 50) return "/levels/bronze-star-member.png";
  return "/levels/novice-member.png";
}

export default function LevelBadge({ points, size }: { points: number; size: number }) {
  return (
    <img
      src={levelBadgeSrc(points)}
      alt=""
      width={size}
      height={size}
      style={{ display: "inline-block", verticalAlign: "middle", flexShrink: 0 }}
    />
  );
}
