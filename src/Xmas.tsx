import { useId, useLayoutEffect, useRef, useState } from "react";

/**
 * Seasonal Christmas decor for the big PURKUPRO banner logo: a string of lights
 * wrapped sloppily around the black PURKUPRO bar and a Santa hat tossed on the badge.
 * Shows from 1 Dec to 6 Jan. To remove for good: delete this file, the <Xmas />
 * line + import in components.tsx and the Christmas block at the end of extra.css.
 */
export const xmasOn = (d = new Date()) => d.getMonth() === 11 || (d.getMonth() === 0 && d.getDate() <= 6);

const COLORS = ["#ff2d2d", "#22d84a", "#ffd21f", "#2f86ff", "#ff8a00", "#ff4fd8"];
// Fixed "random" wobble so the string looks hand-thrown but is the same every time.
const J = [3, -5, 6, -2, 4, -6, 2, 5, -3, 6, -4, 1, 5, -5];

type Box = { w: number; h: number; x0: number; x1: number; top: number; bot: number; plateEnd: number };
type Seg = { d: string; front: boolean; bulbs: number };

/** Build the wire as front/back pieces: diagonals across the face of the bar, returns hidden behind it. */
function wire(b: Box): Seg[] {
  const s: Seg[] = [];
  const { x0, x1, top, bot } = b;
  const T = (i: number) => top - 6 + J[i % J.length] * 0.5;
  const B = (x: number, i: number) => bot + (x < b.plateEnd ? 1 : 7) + J[(i + 3) % J.length] * 0.4;
  // Tail hanging off the left of the badge, slung over the top of the badge into the bar.
  s.push({ d: `M -10 ${b.h * 0.85} C -12 ${b.h * 0.4}, 6 6, 34 4 S ${x0 - 6} ${top - 14}, ${x0 + 18} ${T(0)}`, front: true, bulbs: 4 });
  const n = 4, span = x1 - 34 - (x0 + 18);
  let tx = x0 + 18;
  for (let i = 0; i < n; i++) {
    const bx = tx + (span / n) * 0.62 + J[i + 2];
    const nx = i === n - 1 ? x1 - 16 : tx + span / n + J[i + 5];
    const sag = 10 + J[i + 1];
    // front: top edge down across the letters to the bottom edge, bowed and lumpy
    s.push({ d: `M ${tx} ${T(i)} C ${tx + 10 + sag} ${top + 14}, ${bx - 14} ${bot - 8 + J[i]}, ${bx} ${B(bx, i)}`, front: true, bulbs: 2 });
    // back: under the bar and back up behind it
    s.push({ d: `M ${bx} ${B(bx, i)} C ${bx + 8} ${bot + 10}, ${nx - 6} ${top - 12}, ${nx} ${T(i + 1)}`, front: false, bulbs: 0 });
    tx = nx;
  }
  // Loose end: over the right end of the bar, droops down in a sloppy loop.
  s.push({ d: `M ${tx} ${T(n)} C ${x1 + 6} ${top - 10}, ${x1 + 22} ${top + 20}, ${x1 + 6} ${bot + 14} S ${x1 - 34} ${bot + 34}, ${x1 - 22} ${bot + 16}`, front: true, bulbs: 4 });
  return s;
}

function Segment({ seg, start, gid }: { seg: Seg; start: number; gid: string }) {
  const ref = useRef<SVGPathElement>(null);
  const [pts, setPts] = useState<{ x: number; y: number; a: number }[]>([]);
  useLayoutEffect(() => {
    const p = ref.current;
    if (!p || !seg.bulbs || !p.getTotalLength) return setPts([]);
    const L = p.getTotalLength(), r: { x: number; y: number; a: number }[] = [];
    for (let i = 0; i < seg.bulbs; i++) {
      // on the short diagonals keep bulbs high so they don't cover the MENU plate
      const f = seg.bulbs === 2 ? [0.12, 0.5][i] : (i + 0.5) / seg.bulbs;
      const a = p.getPointAtLength(f * L);
      // Bulbs hang down by gravity, each a little crooked.
      r.push({ x: a.x, y: a.y, a: J[(start + i) % J.length] * 4 });
    }
    setPts(r);
  }, [seg.d, seg.bulbs, start]);
  return (
    <>
      <path ref={ref} d={seg.d} fill="none" stroke="#14210c" strokeWidth={2.6} strokeLinecap="round" />
      <path d={seg.d} fill="none" stroke="#4a6a2c" strokeWidth={0.9} strokeLinecap="round" strokeDasharray="3 4" opacity={0.8} />
      {pts.map((p, i) => {
        const k = (start + i) % COLORS.length, c = COLORS[k];
        return (
          <g key={i} transform={`translate(${p.x} ${p.y}) rotate(${p.a})`}>
            <circle className="xg" cx={0} cy={13} r={13} fill={c} style={{ animationDelay: `${((start + i) * 0.41) % 2.4}s` }} />
            {/* socket with ridges */}
            <rect x={-3.4} y={-1.5} width={6.8} height={7} rx={1.4} fill="#2a3a1c" />
            <path d="M -3.4 1.2 H 3.4 M -3.4 3.6 H 3.4" stroke="#56703c" strokeWidth={0.8} />
            {/* glass: tapered bulb with a lit core */}
            <path d="M -3 5 C -7 9, -7.5 17, -3.5 21.5 C -1.6 23.6, 1.6 23.6, 3.5 21.5 C 7.5 17, 7 9, 3 5 Z" fill={`url(#${gid}b${k})`} />
            <path d="M -1.8 8 C -4.4 11, -4.6 15, -3 18.5" stroke="#fff" strokeWidth={1.4} strokeLinecap="round" fill="none" opacity={0.75} />
            <circle cx={2} cy={9} r={0.9} fill="#fff" opacity={0.8} />
          </g>
        );
      })}
    </>
  );
}

function Lights({ box, front, gid }: { box: Box; front: boolean; gid: string }) {
  let n = 0;
  const segs = wire(box).map((s) => {
    const start = n;
    n += s.bulbs;
    return { s, start };
  });
  return (
    <svg className="xmas-lights" width={box.w} height={box.h} viewBox={`0 0 ${box.w} ${box.h}`}>
      {front && (
        <defs>
          {COLORS.map((c, k) => (
            <radialGradient key={k} id={`${gid}b${k}`} cx="45%" cy="55%" r="65%">
              <stop offset="0" stopColor="#fff" />
              <stop offset="0.25" stopColor={c} stopOpacity={0.95} />
              <stop offset="1" stopColor={c} stopOpacity={0.75} />
            </radialGradient>
          ))}
        </defs>
      )}
      {segs.filter(({ s }) => s.front === front).map(({ s, start }, i) => (
        <Segment key={i} seg={s} start={start} gid={gid} />
      ))}
    </svg>
  );
}

function Hat({ gid }: { gid: string }) {
  const g = (s: string) => `url(#${gid}${s})`;
  // fluffy fur edge: a row of overlapping puffs along the band
  const puffs = Array.from({ length: 13 }, (_, i) => {
    const t = i / 12, x = 8 + t * 88, y = 70 - Math.sin(t * Math.PI) * 9 + (t > 0.5 ? (t - 0.5) * 8 : 0);
    return { x, y, r: 6.5 + ((i * 7) % 3) };
  });
  return (
    <svg className="xmas-hat" viewBox="0 0 120 96">
      <defs>
        <linearGradient id={`${gid}red`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ff4a4a" />
          <stop offset="0.45" stopColor="#d9141f" />
          <stop offset="1" stopColor="#8c0912" />
        </linearGradient>
        <radialGradient id={`${gid}fur`} cx="40%" cy="35%" r="70%">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="0.7" stopColor="#f1f1ea" />
          <stop offset="1" stopColor="#cfcfc4" />
        </radialGradient>
      </defs>
      {/* body of the hat, the tip flopping over to the right */}
      <path d="M 10 70 C 14 44, 32 16, 60 10 C 82 6, 100 18, 108 40 C 110 46, 110 52, 108 56 C 102 48, 96 43, 88 41 C 84 48, 88 58, 96 68 Z" fill={g("red")} />
      {/* folds and shading */}
      <path d="M 88 41 C 96 42, 103 48, 108 56 C 106 46, 100 34, 90 30 Z" fill="#7a0710" opacity={0.45} />
      <path d="M 88 41 C 84 48, 88 58, 96 68" stroke="#7a0710" strokeWidth={2.4} strokeLinecap="round" fill="none" opacity={0.6} />
      <path d="M 28 60 C 32 40, 44 24, 62 16" stroke="#ff8080" strokeWidth={4} strokeLinecap="round" fill="none" opacity={0.4} />
      <path d="M 52 64 C 56 50, 62 38, 72 28" stroke="#8c0912" strokeWidth={2.2} strokeLinecap="round" fill="none" opacity={0.5} />
      <path d="M 70 18 C 80 14, 92 18, 100 28" stroke="#ff8080" strokeWidth={2.5} strokeLinecap="round" fill="none" opacity={0.35} />
      {/* fur band */}
      <path d="M 4 68 C 26 56, 70 54, 100 66 C 104 72, 102 80, 96 82 C 70 72, 30 72, 8 84 C 2 80, 0 72, 4 68 Z" fill={g("fur")} />
      {puffs.map((p, i) => (
        <circle key={i} cx={p.x} cy={p.y + (i % 2 ? 7 : 0)} r={p.r} fill={g("fur")} />
      ))}
      <path d="M 10 80 C 34 70, 70 70, 96 78" stroke="#bdbdb2" strokeWidth={1.2} fill="none" opacity={0.7} />
      {/* pom-pom: a cluster of puffs */}
      {[[108, 60, 9], [114, 65, 6.5], [102, 66, 6.5], [109, 70, 6.5], [104, 55, 6], [113, 56, 6]].map(([x, y, r], i) => (
        <circle key={i} cx={x} cy={y} r={r} fill={g("fur")} />
      ))}
      <circle cx={105} cy={58} r={3} fill="#fff" />
    </svg>
  );
}

export function Xmas() {
  const ref = useRef<HTMLSpanElement>(null);
  const gid = useId().replace(/:/g, "");
  const [box, setBox] = useState<Box | null>(null);
  useLayoutEffect(() => {
    const el = ref.current?.parentElement;
    if (!el) return;
    const measure = () => {
      const L = el.getBoundingClientRect(), bar = el.querySelector("b")?.getBoundingClientRect(), tab = el.querySelector(".mtab")?.getBoundingClientRect();
      if (!bar || !L.width) return;
      setBox({ w: L.width, h: L.height, x0: bar.left - L.left, x1: bar.right - L.left, top: bar.top - L.top, bot: bar.bottom - L.top, plateEnd: tab ? tab.right - L.left + 8 : -1 });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    document.fonts?.ready.then(measure);
    return () => ro.disconnect();
  }, []);
  if (!xmasOn()) return null;
  return (
    <>
      {/* the parts of the string that go round the back sit behind the bar */}
      <span className="xmas back" aria-hidden="true">{box && <Lights box={box} front={false} gid={gid} />}</span>
      <span ref={ref} className="xmas" aria-hidden="true">
        {box && <Lights box={box} front gid={gid} />}
        <Hat gid={gid} />
      </span>
    </>
  );
}
