import { useLayoutEffect, useRef, useState } from "react";

/**
 * Seasonal Christmas decor for the big PURKUPRO banner logo: a sloppy string of
 * lights and a Santa hat tossed on the round badge.
 * Shows from 1 Dec to 6 Jan. To remove for good: delete this file and the
 * <Xmas /> line + import in components.tsx (and the .xmas rules in extra.css).
 */
export const xmasOn = (d = new Date()) => d.getMonth() === 11 || (d.getMonth() === 0 && d.getDate() <= 6);

const COLORS = ["#ff3b30", "#2bd94a", "#ffd60a", "#2f8bff", "#ff8a00", "#ff4fd8"];

// Wire in logo coordinates (viewBox 0 0 360 110). Deliberately lumpy and uneven.
const WIRE =
  "M -6 70 C 6 40, 20 14, 46 22 S 78 44, 96 36 C 118 24, 128 60, 158 52 S 196 18, 222 30 " +
  "C 246 42, 252 66, 282 58 S 322 20, 338 40 C 350 56, 344 84, 352 98";
// A second, looser strand that slipped down the right end of the bar.
const DROOP = "M 300 62 C 312 92, 336 96, 346 78";

function Strand({ d, n, offset = 0 }: { d: string; n: number; offset?: number }) {
  const ref = useRef<SVGPathElement>(null);
  const [pts, setPts] = useState<{ x: number; y: number; a: number }[]>([]);
  useLayoutEffect(() => {
    const p = ref.current;
    if (!p || !p.getTotalLength) return;
    const L = p.getTotalLength(), r: { x: number; y: number; a: number }[] = [];
    for (let i = 0; i < n; i++) {
      const s = ((i + 0.5) / n) * L;
      const a = p.getPointAtLength(s), b = p.getPointAtLength(Math.min(L, s + 1));
      // Bulbs hang roughly downward but a little crooked, like real ones.
      const tilt = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
      r.push({ x: a.x, y: a.y, a: tilt * 0.35 + (i % 2 ? 14 : -12) });
    }
    setPts(r);
  }, [d, n]);
  return (
    <>
      <path ref={ref} d={d} fill="none" stroke="#1d2b12" strokeWidth={2.2} strokeLinecap="round" />
      {pts.map((p, i) => {
        const c = COLORS[(i + offset) % COLORS.length];
        return (
          <g key={i} transform={`translate(${p.x} ${p.y}) rotate(${p.a})`}>
            <rect x={-2.6} y={-1} width={5.2} height={5} rx={1} fill="#333" />
            <ellipse className="xb" cx={0} cy={11} rx={5.4} ry={8.4} fill={c} style={{ color: c, animationDelay: `${(i * 0.37) % 2.2}s` }} />
            <ellipse cx={-1.6} cy={7} rx={1.3} ry={2.6} fill="#fff" opacity={0.55} />
          </g>
        );
      })}
    </>
  );
}

export function Xmas() {
  if (!xmasOn()) return null;
  return (
    <span className="xmas" aria-hidden="true">
      <svg className="xmas-lights" viewBox="0 0 360 110">
        <Strand d={DROOP} n={4} offset={3} />
        <Strand d={WIRE} n={15} />
      </svg>
      <svg className="xmas-hat" viewBox="0 0 100 80">
        {/* floppy red cone, tip flopped over to the right */}
        <path d="M 14 58 C 18 30, 36 8, 60 6 C 78 5, 90 16, 92 34 C 84 26, 74 22, 66 26 C 72 36, 78 48, 86 56 Z" fill="#d7192a" />
        <path d="M 60 6 C 78 5, 90 16, 92 34 C 86 28, 78 25, 70 26 C 66 18, 62 11, 60 6 Z" fill="#a80f1d" />
        <path d="M 24 50 C 34 36, 50 22, 62 16" stroke="#ff5a5a" strokeWidth={3} fill="none" opacity={0.5} strokeLinecap="round" />
        {/* fur band, a bit lumpy */}
        <path d="M 6 60 C 22 50, 60 48, 92 58 C 96 62, 95 70, 90 72 C 62 64, 28 64, 10 74 C 4 72, 2 64, 6 60 Z" fill="#fbfbf6" stroke="#ddd" strokeWidth={1} />
        {/* pom-pom */}
        <circle cx={92} cy={38} r={9} fill="#fbfbf6" stroke="#ddd" strokeWidth={1} />
      </svg>
    </span>
  );
}
