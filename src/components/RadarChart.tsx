// Opinion Wall — hexagon radar, pure SVG.
// Six dimensions: Economy, Diplomacy, Leadership, Public Trust,
// Social Policy, Communication. Neutral 50 to start; positive reasons
// push toward 100, negative toward 0. With no votes at all the hexagon
// is a dashed neutral outline. Click to enlarge.
// The radar reflects overall PROS/CONS sentiment (seed counts + live
// reasons); there is no per-dimension voting yet, so all six axes share
// the same value and the caption says so — no invented precision.

"use client";

import { useState } from "react";

export const RADAR_DIMS = [
  "Economy", "Diplomacy", "Leadership",
  "Public Trust", "Social Policy", "Communication",
];

function polar(cx: number, cy: number, r: number, angleDeg: number): [number, number] {
  const a = ((angleDeg - 90) * Math.PI) / 180;
  return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
}

function RadarSvg({ value, hasVotes, size }: { value: number; hasVotes: boolean; size: number }) {
  const c = size / 2;
  const R = size / 2 - 34;
  const rings = [0.25, 0.5, 0.75, 1];
  const pts = RADAR_DIMS.map((_, i) => {
    const [x, y] = polar(c, c, (R * value) / 100, i * 60);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(" ");
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label="Opinion radar">
      {rings.map((f) => {
        const ring = RADAR_DIMS.map((_, i) => {
          const [x, y] = polar(c, c, R * f, i * 60);
          return `${x.toFixed(1)},${y.toFixed(1)}`;
        }).join(" ");
        return <polygon key={f} points={ring} fill="none" stroke="#d1d5db" strokeWidth="1" />;
      })}
      {RADAR_DIMS.map((_, i) => {
        const [x, y] = polar(c, c, R, i * 60);
        return <line key={i} x1={c} y1={c} x2={x} y2={y} stroke="#e5e7eb" strokeWidth="1" />;
      })}
      <polygon
        points={pts}
        fill={hasVotes ? "rgba(22,163,74,0.18)" : "none"}
        stroke={hasVotes ? "#16a34a" : "#9ca3af"}
        strokeWidth="2"
        strokeDasharray={hasVotes ? undefined : "5 4"}
      />
      {RADAR_DIMS.map((d, i) => {
        const [x, y] = polar(c, c, R + 22, i * 60);
        return (
          <text key={d} x={x} y={y} textAnchor="middle" dominantBaseline="middle" fontSize="10.5" fill="#374151">
            {d}
          </text>
        );
      })}
      <text x={c} y={c} textAnchor="middle" dominantBaseline="middle" fontSize="13" fontWeight="700" fill="#10233f">
        {hasVotes ? Math.round(value) : "—"}
      </text>
    </svg>
  );
}

export default function RadarChart({
  positive, negative,
}: {
  positive: number;
  negative: number;
}) {
  const [enlarged, setEnlarged] = useState(false);
  const total = positive + negative;
  const hasVotes = total > 0;
  // Smoothed toward neutral 50 when votes are few.
  const value = hasVotes ? 50 + (50 * (positive - negative)) / (total + 6) : 50;
  return (
    <div style={{ marginTop: 16 }}>
      <button
        onClick={() => setEnlarged(true)}
        aria-label="Enlarge radar"
        style={{ border: "1px solid #e5e7eb", borderRadius: 12, background: "#fff", padding: 8, cursor: "zoom-in" }}
      >
        <RadarSvg value={value} hasVotes={hasVotes} size={220} />
      </button>
      <p style={{ fontSize: 12, color: "#6b7280", margin: "6px 0 0", maxWidth: 240 }}>
        {hasVotes
          ? "Radar reflects overall PROS / CONS sentiment. Tap to enlarge."
          : "No votes yet — dashed neutral outline. Be the first to post."}
      </p>
      {enlarged && (
        <div
          role="dialog"
          aria-label="Opinion radar, enlarged"
          onClick={() => setEnlarged(false)}
          style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,.55)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 95, padding: 16, cursor: "zoom-out" }}
        >
          <div onClick={(e) => e.stopPropagation()} style={{ background: "#fff", borderRadius: 16, padding: 20, cursor: "default" }}>
            <RadarSvg value={value} hasVotes={hasVotes} size={360} />
            <p style={{ fontSize: 13, color: "#6b7280", textAlign: "center" }}>
              {RADAR_DIMS.join(" · ")}
            </p>
            <div style={{ textAlign: "center" }}>
              <button onClick={() => setEnlarged(false)} style={{ padding: "8px 18px", borderRadius: 8, border: "1px solid #d1d5db", background: "#fff", cursor: "pointer" }}>Close</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
