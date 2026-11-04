import { hex } from "../lib/theme";

/** Лёгкий график: по точке на тренировку, без осей — важна форма кривой */
export default function Spark({ points, colorKey = "mint", width = 78, height = 26, max: cap = 12 }) {
  const list = points.slice(-cap);
  if (list.length < 2) return <div style={{ width, height }} />;
  const tops = list.map((p) => p.top);
  const low = Math.min(...tops);
  const high = Math.max(...tops);
  const span = high - low || 1;
  const step = width / (list.length - 1);
  const y = (v) => height - ((v - low) / span) * (height - 4) - 2;
  const d = list.map((p, i) => `${i ? "L" : "M"}${(i * step).toFixed(1)},${y(p.top).toFixed(1)}`).join(" ");
  return (
    <svg width={width} height={height} className="block" aria-hidden>
      <path d={d} fill="none" stroke={hex(colorKey)} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={width} cy={y(tops[tops.length - 1])} r="2.4" fill={hex(colorKey)} />
    </svg>
  );
}
