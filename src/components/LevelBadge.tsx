// Opinion Wall — level badge images (Li, 2026-12-07).
// The three star-member badges Li supplied for the three user levels:
//   0-29 points    -> Bronze Star member (/levels/bronze-star-member.png)
//   30-99 points   -> Silver Star member (/levels/silver-star-member.png)
//   100+ points    -> Gold Star member   (/levels/gold-star-member.png)
// Files are 256px, optimized from the 704px originals Li uploaded
// (workspace/user/files/silver_star_member.zip). The images carry the
// English level text baked in; the level NAME in the current UI
// language is always shown as text next to the badge, so the image
// itself is decorative (alt="").

export function levelBadgeSrc(points: number): string {
  return points >= 100
    ? "/levels/gold-star-member.png"
    : points >= 30
      ? "/levels/silver-star-member.png"
      : "/levels/bronze-star-member.png";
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
