// Opinion Wall — support/oppose icons (Li, 2026-12-07).
// Li supplied two thumbs images to replace the 👍/👎 emoji everywhere:
//   positive (support) -> green thumbs-up   (/stance/support.png)
//   negative (oppose)  -> red thumbs-down   (/stance/oppose.png)
// Files are 128px, optimized from the 512px originals Li uploaded
// (workspace/user/files/suoport.zip). Display size is capped at 64px
// per Li ("可以大一点但是不要超过64x64"): 48px in the composer stance
// selector, 28px in wall headers / PROS-CONS bar, 20px inline with
// counts. The images are decorative (alt="") — the Support/Oppose
// meaning is always in the adjacent text.

export default function StanceIcon({ stance, size }: { stance: "positive" | "negative"; size: number }) {
  return (
    <img
      src={stance === "positive" ? "/stance/support.png" : "/stance/oppose.png"}
      alt=""
      width={size}
      height={size}
      style={{ display: "inline-block", verticalAlign: "middle", flexShrink: 0 }}
    />
  );
}
