// Opinion Wall — level badge images (Li, 2026-12-07; 6-tier ranks, Li 2026-12-09).
// Ranks (same thresholds as /points): Novice 0-49, Bronze 50-199,
// Silver 200-499, Gold 500-999, Platinum 1000-1999, Diamond 2000+.
// Badge images exist only for the three star ranks Li supplied
// (金星 = Gold, 银星 = Silver, 铜星 = Bronze):
//   50-199 points   -> Bronze Star member (/levels/bronze-star-member.png)
//   200-499 points  -> Silver Star member (/levels/silver-star-member.png)
//   500-999 points  -> Gold Star member   (/levels/gold-star-member.png)
// Novice / Platinum / Diamond have no badge image yet — the level NAME
// (text) still shows next to where the badge would be.
// Files are 256px, optimized from the 704px originals Li uploaded
// (workspace/user/files/silver_star_member.zip). The images carry the
// English level text baked in; the level NAME in the current UI
// language is always shown as text next to the badge, so the image
// itself is decorative (alt="").

export function levelBadgeSrc(points: number): string | null {
  if (points >= 500 && points < 1000) return "/levels/gold-star-member.png";
  if (points >= 200 && points < 500) return "/levels/silver-star-member.png";
  if (points >= 50 && points < 200) return "/levels/bronze-star-member.png";
  return null;
}

export default function LevelBadge({ points, size }: { points: number; size: number }) {
  const src = levelBadgeSrc(points);
  if (!src) return null;
  return (
    <img
      src={src}
      alt=""
      width={size}
      height={size}
      style={{ display: "inline-block", verticalAlign: "middle", flexShrink: 0 }}
    />
  );
}
