// Opinion Wall — hexagon radar, pure SVG.
// Six dimensions: Economy, Diplomacy, Leadership, Public Trust,
// Social Policy, Communication. Neutral 50 to start; positive reasons
// push toward 100, negative toward 0. With no votes at all the hexagon
// is a dashed neutral outline. Click to enlarge.
// Each axis is scored from the posts tagged with that dimension
// (per-dimension votes; Li, 2026-12-06 — a negative post about
// diplomacy pulls only Diplomacy down). A dimension with no tagged
// posts stays at neutral 50. The centre number is the OVERALL score
// from all posts, as before. Labels sit on a viewBox widened by 96px
// so the left-side labels ("Social Policy", "Communication") can
// never clip at the edge.

"use client";

import { useState } from "react";
import { useApp } from "@/lib/store";
import type { DimVotes } from "@/lib/store";
import type { Dict } from "@/lib/i18n";

export const RADAR_DIMS = [
  "Economy", "Diplomacy", "Leadership",
  "Public Trust", "Social Policy", "Communication",
];

// English label -> i18n key. The DB stores the English labels and the
// submit logic keeps them; only the display layer translates.
export const DIM_KEY: Record<string, keyof Dict> = {
  Economy: "dimEconomy",
  Diplomacy: "dimDiplomacy",
  Leadership: "dimLeadership",
  "Public Trust": "dimPublicTrust",
  "Social Policy": "dimSocialPolicy",
  Communication: "dimCommunication",
};

function polar(cx: number, cy: number, r: number, angleDeg: number): [number, number] {
  const a = ((angleDeg - 90) * Math.PI) / 180;
  return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
}

function RadarSvg({ values, centre, hasVotes, size, labels }: { values: number[]; centre: number; hasVotes: boolean; size: number; labels: string[] }) {
  const w = size + 96;
  const c = w / 2;
  const cy = size / 2;
  const R = size / 2 - 34;
  const rings = [0.25, 0.5, 0.75, 1];
  const pts = RADAR_DIMS.map((_, i) => {
    const [x, y] = polar(c, cy, (R * values[i]) / 100, i * 60);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(" ");
  return (
    <svg width={w} height={size} viewBox={`0 0 ${w} ${size}`} role="img" aria-label="Opinion radar" style={{ maxWidth: "100%", height: "auto", display: "block", margin: "0 auto" }}>
      {rings.map((f) => {
        const ring = RADAR_DIMS.map((_, i) => {
          const [x, y] = polar(c, cy, R * f, i * 60);
          return `${x.toFixed(1)},${y.toFixed(1)}`;
        }).join(" ");
        return <polygon key={f} points={ring} fill="none" stroke="#d1d5db" strokeWidth="1" />;
      })}
      {RADAR_DIMS.map((_, i) => {
        const [x, y] = polar(c, cy, R, i * 60);
        return <line key={i} x1={c} y1={cy} x2={x} y2={y} stroke="#e5e7eb" strokeWidth="1" />;
      })}
      {/* No-votes baseline (Li feedback, 2026-12-09): the dashed 50%
          outline alone coincides with the 0.5 grid ring, so the empty
          radar read as blank. A faint grey fill makes the neutral
          hexagon visible as a shape; votes keep the green fill. */}
      <polygon
        points={pts}
        fill={hasVotes ? "rgba(22,163,74,0.18)" : "rgba(156,163,175,0.10)"}
        stroke={hasVotes ? "#16a34a" : "#9ca3af"}
        strokeWidth="2"
        strokeDasharray={hasVotes ? undefined : "5 4"}
      />
      {RADAR_DIMS.map((d, i) => {
        const [x, y] = polar(c, cy, R + 22, i * 60);
        return (
          <text key={d} x={x} y={y} textAnchor="middle" dominantBaseline="middle" fontSize="10.5" fill="#374151">
            {labels[i]}
          </text>
        );
      })}
      <text x={c} y={cy} textAnchor="middle" dominantBaseline="middle" fontSize="13" fontWeight="700" fill="#10233f">
        {hasVotes ? Math.round(centre) : "—"}
      </text>
    </svg>
  );
}

export default function RadarChart({
  positive, negative, dimVotes,
}: {
  positive: number;
  negative: number;
  dimVotes?: DimVotes;
}) {
  const { t } = useApp();
  const [enlarged, setEnlarged] = useState(false);
  const labels = RADAR_DIMS.map((d) => t(DIM_KEY[d]));
  const total = positive + negative;
  const hasVotes = total > 0;
  // Smoothed toward neutral 50 when votes are few.
  const value = hasVotes ? 50 + (50 * (positive - negative)) / (total + 6) : 50;
  // Per-axis value: same smoothing, from that dimension's own votes;
  // a dimension with no tagged posts stays at neutral 50.
  const values = RADAR_DIMS.map((d) => {
    const dv = dimVotes?.[d];
    if (!dv) return 50;
    const dt = dv.pos + dv.neg;
    return dt > 0 ? 50 + (50 * (dv.pos - dv.neg)) / (dt + 6) : 50;
  });
  return (
    <div>
      <button
        onClick={() => setEnlarged(true)}
        aria-label="Enlarge radar"
        style={{ border: "none", borderRadius: 12, background: "#fff", padding: 8, cursor: "zoom-in", display: "block", width: "100%" }}
      >
        <RadarSvg values={values} centre={value} hasVotes={hasVotes} size={220} labels={labels} />
      </button>
      <p style={{ fontSize: 11, color: "#6b7280", margin: "6px 0 0", textAlign: "center" }}>
        {t("radarCaption")}
      </p>
      {enlarged && (
        <div
          role="dialog"
          aria-label="Opinion radar, enlarged"
          onClick={() => setEnlarged(false)}
          style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,.55)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 95, padding: 16, cursor: "zoom-out" }}
        >
          <div onClick={(e) => e.stopPropagation()} style={{ background: "#fff", borderRadius: 16, padding: 20, cursor: "default", maxWidth: 480, width: "100%" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8, marginBottom: 8 }}>
              <b style={{ color: "#10233f", fontSize: 15 }}>{t("radarTitle")}</b>
              <span style={{ fontSize: 12, color: "#6b7280", whiteSpace: "nowrap" }}>{t("radarNeutral")}</span>
            </div>
            <RadarSvg values={values} centre={value} hasVotes={hasVotes} size={360} labels={labels} />
            <p style={{ fontSize: 13, color: "#6b7280", textAlign: "center" }}>
              {labels.join(" · ")}
            </p>
            <button onClick={() => setEnlarged(false)} style={{ display: "block", width: "100%", padding: "10px 18px", borderRadius: 999, border: "none", background: "#111827", color: "#fff", fontWeight: 700, cursor: "pointer", fontSize: 14 }}>{t("close")}</button>
          </div>
        </div>
      )}
    </div>
  );
}
