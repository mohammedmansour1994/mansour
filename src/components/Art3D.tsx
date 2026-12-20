// Original 3D-style (isometric) illustrations for the Mansour system, drawn in SVG.
// Every face is a flat shade of one colour, so the shapes read as solid blocks
// without gradients or ids, and the art works in server components, dark mode and print.
// Decorative only: aria-hidden.
import type { ModuleKey } from "@/lib/theme";

type P = [number, number];
const C = 0.866; // cos 30°

/** Isometric projection around an origin: X goes down-right, Y goes down-left, Z goes up. */
function iso(ox: number, oy: number) {
  return (x: number, y: number, z: number): P => [ox + (x - y) * C, oy + (x + y) * 0.5 - z];
}
const pts = (a: P[]) => a.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" ");

/** Lighten (amt > 0) or darken (amt < 0) a #rrggbb colour. */
function shade(hex: string, amt: number) {
  const n = parseInt(hex.slice(1), 16);
  const f = (v: number) => Math.round(amt >= 0 ? v + (255 - v) * amt : v * (1 + amt));
  const r = f((n >> 16) & 255), g = f((n >> 8) & 255), b = f(n & 255);
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}

type Proj = ReturnType<typeof iso>;

/** A solid block: top face light, left face mid, right face dark. */
function Box({ p, x, y, z = 0, w, d, h, color, k }: { p: Proj; x: number; y: number; z?: number; w: number; d: number; h: number; color: string; k?: string }) {
  const top = [p(x, y, z + h), p(x + w, y, z + h), p(x + w, y + d, z + h), p(x, y + d, z + h)];
  const right = [p(x + w, y, z), p(x + w, y + d, z), p(x + w, y + d, z + h), p(x + w, y, z + h)];
  const left = [p(x, y + d, z), p(x + w, y + d, z), p(x + w, y + d, z + h), p(x, y + d, z + h)];
  return (
    <g key={k}>
      <polygon points={pts(left)} fill={shade(color, -0.08)} />
      <polygon points={pts(right)} fill={shade(color, -0.3)} />
      <polygon points={pts(top)} fill={shade(color, 0.28)} />
    </g>
  );
}

/** A disc / cylinder standing on the ground (coins, wheels lying flat, pedestals). */
function Cyl({ cx, cy, r, h, color }: { cx: number; cy: number; r: number; h: number; color: string }) {
  const ry = r * 0.55;
  return (
    <g>
      <path d={`M${cx - r} ${cy} v${-h} a${r} ${ry} 0 0 0 ${2 * r} 0 v${h} a${r} ${ry} 0 0 1 ${-2 * r} 0z`} fill={shade(color, -0.22)} />
      <ellipse cx={cx} cy={cy - h} rx={r} ry={ry} fill={shade(color, 0.25)} />
      <ellipse cx={cx} cy={cy - h} rx={r * 0.66} ry={ry * 0.66} fill="none" stroke={shade(color, -0.1)} strokeOpacity="0.5" strokeWidth="1.5" />
    </g>
  );
}

/** A ball with a highlight, so it looks round. */
function Ball({ cx, cy, r, color }: { cx: number; cy: number; r: number; color: string }) {
  return (
    <g>
      <circle cx={cx} cy={cy} r={r} fill={color} />
      <path d={`M${cx - r} ${cy} a${r} ${r} 0 0 0 ${2 * r} 0 a${r} ${r * 0.7} 0 0 1 ${-2 * r} 0z`} fill={shade(color, -0.25)} opacity="0.7" />
      <circle cx={cx - r * 0.35} cy={cy - r * 0.4} r={r * 0.28} fill="#fff" opacity="0.55" />
    </g>
  );
}

/** A map pin with depth. */
function Pin({ x, y, s = 1, color }: { x: number; y: number; s?: number; color: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <ellipse cx="0" cy="2" rx="9" ry="3.5" fill="#0b1b3f" opacity="0.15" />
      <path d="M0 0c-8-10-13-17-13-24a13 13 0 1 1 26 0c0 7-5 14-13 24z" fill={shade(color, -0.2)} />
      <path d="M0 -2c-7-9-11-15-11-22a11 11 0 1 1 22 0c0 7-4 13-11 22z" fill={color} />
      <circle cx="0" cy="-24" r="4.5" fill="#fff" />
    </g>
  );
}

/** Soft floating shapes behind every scene. */
function Floaters({ color }: { color: string }) {
  return (
    <g>
      <ellipse cx="120" cy="140" rx="96" ry="14" fill={color} opacity="0.12" />
      <circle cx="26" cy="34" r="7" fill={color} opacity="0.3" />
      <circle cx="214" cy="26" r="4" fill="#f5b83d" opacity="0.8" />
      <rect x="200" y="96" width="10" height="10" rx="2" transform="rotate(20 205 101)" fill={color} opacity="0.35" />
      <path d="M36 98l3 6 6 3-6 3-3 6-3-6-6-3 6-3z" fill="#f5b83d" opacity="0.85" />
    </g>
  );
}

const GOLD = "#f5b83d";

function scene(module: ModuleKey, hue: string) {
  const p = iso(120, 80);
  switch (module) {
    case "finance": {
      const bars = [18, 30, 44, 60];
      return (
        <>
          <Box p={p} x={-34} y={-4} w={84} d={30} h={6} color="#e2e8f0" />
          {bars.map((h, i) => <Box key={i} k={String(i)} p={p} x={-30 + i * 20} y={2} z={6} w={14} d={14} h={h} color={hue} />)}
          {[0, 1, 2, 3, 4].map((i) => <Cyl key={i} cx={62} cy={128 - i * 7} r={20} h={7} color={GOLD} />)}
          {[0, 1, 2].map((i) => <Cyl key={`b${i}`} cx={190} cy={110 - i * 7} r={16} h={7} color={GOLD} />)}
          <path d="M70 52l30-14 22 6 34-24" stroke={GOLD} strokeWidth="5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M144 18l13 1-3 13" stroke={GOLD} strokeWidth="5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        </>
      );
    }
    case "hr":
      return (
        <>
          <Box p={p} x={-30} y={-30} w={66} d={66} h={8} color="#e2e8f0" />
          {[[-14, -14, "#6366f1"], [14, -6, hue], [-6, 16, "#f59e0b"]].map(([x, y, c], i) => {
            const [sx, sy] = p(x as number, y as number, 8);
            return (
              <g key={i}>
                <path d={`M${sx - 13} ${sy} v-18 a13 9 0 0 1 26 0 v18 a13 6 0 0 1 -26 0z`} fill={shade(c as string, -0.15)} />
                <ellipse cx={sx} cy={sy - 18} rx="13" ry="7" fill={shade(c as string, 0.2)} />
                <Ball cx={sx} cy={sy - 34} r={10} color="#fcd9b6" />
              </g>
            );
          })}
          {/* ID card */}
          <g transform="translate(176 30) rotate(8)">
            <rect x="3" y="4" width="46" height="60" rx="7" fill={shade(hue, -0.35)} />
            <rect width="46" height="60" rx="7" fill="#fff" stroke={shade(hue, 0.4)} strokeWidth="2" />
            <rect width="46" height="14" rx="7" fill={hue} />
            <circle cx="23" cy="28" r="8" fill={shade(hue, 0.55)} />
            <rect x="9" y="42" width="28" height="4" rx="2" fill="#cbd5e1" />
            <rect x="13" y="50" width="20" height="4" rx="2" fill="#e2e8f0" />
          </g>
        </>
      );
    case "operations":
      return (
        <>
          <path d="M20 120 C 60 90, 90 140, 130 110 S 190 70, 222 86" stroke={hue} strokeOpacity="0.55" strokeWidth="3" strokeDasharray="2 8" strokeLinecap="round" fill="none" />
          <Box p={p} x={-24} y={-4} w={36} d={36} h={34} color={hue} />
          <Box p={p} x={18} y={6} w={26} d={26} h={22} color={GOLD} />
          <Box p={p} x={-10} y={6} z={34} w={22} d={22} h={18} color={shade(hue, 0.15)} />
          {/* tape on the big box */}
          <polygon points={pts([p(-24, 10, 34), p(12, 10, 34), p(12, 18, 34), p(-24, 18, 34)])} fill="#fff" opacity="0.45" />
          <Pin x={30} y={112} color="#6366f1" />
          <Pin x={214} y={84} s={1.2} color={hue} />
        </>
      );
    case "fleet": {
      return (
        <>
          <Box p={p} x={-46} y={-8} w={92} d={46} h={4} color="#cbd5e1" />
          {/* body */}
          <Box p={p} x={-34} y={0} z={10} w={70} d={32} h={16} color={hue} />
          {/* cabin */}
          <Box p={p} x={-16} y={3} z={26} w={36} d={26} h={14} color={shade(hue, 0.1)} />
          {/* windows */}
          <polygon points={pts([p(20, 6, 28), p(20, 26, 28), p(20, 26, 38), p(20, 6, 38)])} fill="#bae6fd" />
          <polygon points={pts([p(-12, 29, 28), p(16, 29, 28), p(16, 29, 38), p(-12, 29, 38)])} fill="#e0f2fe" />
          {/* wheels */}
          {[[-22, 32], [24, 32]].map(([x, y], i) => { const [sx, sy] = p(x, y, 8); return <g key={i}><circle cx={sx} cy={sy} r="9" fill="#1e293b" /><circle cx={sx} cy={sy} r="4" fill="#cbd5e1" /></g>; })}
          {(() => { const [sx, sy] = p(36, 18, 8); return <g><circle cx={sx} cy={sy} r="9" fill="#0f172a" /><circle cx={sx} cy={sy} r="4" fill="#94a3b8" /></g>; })()}
          {/* headlight */}
          {(() => { const [sx, sy] = p(36, 6, 18); return <circle cx={sx} cy={sy} r="3.5" fill={GOLD} />; })()}
          <Pin x={204} y={70} s={1.1} color="#ef4444" />
        </>
      );
    }
    case "documents":
      return (
        <>
          {[0, 1, 2].map((i) => <Box key={i} k={String(i)} p={p} x={-30} y={-20} z={i * 9} w={60} d={44} h={7} color={i === 2 ? "#ffffff" : shade(hue, 0.5 - i * 0.2)} />)}
          {/* folder */}
          <Box p={p} x={-24} y={-14} z={27} w={48} d={34} h={5} color={GOLD} />
          {/* standing sheet */}
          <g transform="translate(168 24) rotate(-6)">
            <rect x="3" y="4" width="44" height="58" rx="5" fill={shade(hue, -0.3)} />
            <rect width="44" height="58" rx="5" fill="#fff" stroke={shade(hue, 0.45)} strokeWidth="2" />
            {[14, 22, 30, 38].map((y) => <rect key={y} x="8" y={y} width={y === 38 ? 18 : 28} height="4" rx="2" fill="#cbd5e1" />)}
            <circle cx="34" cy="48" r="7" fill={hue} />
            <path d="M30.5 48l2.5 2.5 4.5-5" stroke="#fff" strokeWidth="2" fill="none" strokeLinecap="round" />
          </g>
          {/* paper clip */}
          <path d="M52 40v-14a6 6 0 0 1 12 0v18a3 3 0 0 1-6 0v-14" stroke="#94a3b8" strokeWidth="3" fill="none" strokeLinecap="round" />
        </>
      );
    case "admin":
      return (
        <>
          <Cyl cx={120} cy={128} r={46} h={12} color="#cbd5e1" />
          <g transform="translate(120 32)">
            <path d="M4 4 L44 18 V54 C44 80 26 96 4 104 C-18 96 -36 80 -36 54 V18z" fill={shade(hue, -0.35)} />
            <path d="M0 0 L40 14 V50 C40 76 22 92 0 100 C-22 92 -40 76 -40 50 V14z" fill={hue} />
            <path d="M0 0 L40 14 V50 C40 76 22 92 0 100z" fill={shade(hue, -0.15)} />
            <path d="M-14 50l10 10 20-22" stroke="#fff" strokeWidth="7" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          </g>
          {/* gear */}
          <g transform="translate(196 46)">
            {[0, 45, 90, 135].map((a) => <rect key={a} x="-4" y="-20" width="8" height="40" rx="2" fill="#64748b" transform={`rotate(${a})`} />)}
            <circle r="14" fill="#94a3b8" />
            <circle r="6" fill="#e2e8f0" />
          </g>
          <Ball cx={40} cy={60} r={9} color="#6366f1" />
        </>
      );
    default: {
      // home: a little city of blocks with a delivery box and a pin
      const blocks: [number, number, number, string][] = [[-40, -20, 34, "#6366f1"], [-12, -26, 48, hue], [16, -16, 26, "#38bdf8"], [-30, 10, 20, "#a5b4fc"], [6, 14, 14, GOLD]];
      return (
        <>
          <Box p={p} x={-50} y={-34} w={100} d={76} h={4} color="#e2e8f0" />
          {blocks.map(([x, y, h, c], i) => <Box key={i} k={String(i)} p={p} x={x} y={y} z={4} w={20} d={20} h={h} color={c} />)}
          <Pin x={196} y={70} s={1.2} color="#ef4444" />
          <Ball cx={44} cy={42} r={8} color={GOLD} />
        </>
      );
    }
  }
}

/** The 3D scene for a section of the system (finance, HR, fleet…). */
export function Art3D({ module = "home", hue, className = "" }: { module?: ModuleKey; hue: string; className?: string }) {
  return (
    <svg viewBox="0 0 240 160" className={className} aria-hidden fill="none">
      <Floaters color={hue} />
      <g className="art-float">{scene(module, hue)}</g>
    </svg>
  );
}

/** An open, empty 3D box: shown when a table has no rows yet. */
export function EmptyBox({ className = "" }: { className?: string }) {
  const p = iso(80, 40);
  const c = "#a5b4fc";
  return (
    <svg viewBox="0 0 160 120" className={className} aria-hidden fill="none">
      <ellipse cx="80" cy="104" rx="56" ry="10" fill="#6366f1" opacity="0.1" />
      <Box p={p} x={0} y={0} w={44} d={44} h={34} color={c} />
      <polygon points={pts([p(0, 0, 34), p(44, 0, 34), p(44, 44, 34), p(0, 44, 34)])} fill={shade(c, -0.4)} />
      <circle cx="58" cy="14" r="4" fill="#f5b83d" />
      <path d="M128 18l2.5 5 5 2.5-5 2.5-2.5 5-2.5-5-5-2.5 5-2.5z" fill="#f5b83d" />
      <circle cx="118" cy="50" r="3" fill="#6366f1" opacity="0.5" />
    </svg>
  );
}

/** A tower with lit window bands on both visible faces. */
function Tower({ p, x, y, z, w, d, h, color, lit = "#bfe3ff" }: { p: Proj; x: number; y: number; z: number; w: number; d: number; h: number; color: string; lit?: string }) {
  const bands: number[] = [];
  for (let k = z + 10; k < z + h - 8; k += 12) bands.push(k);
  return (
    <g>
      <Box p={p} x={x} y={y} z={z} w={w} d={d} h={h} color={color} />
      {bands.map((k) => (
        <g key={k}>
          <polygon points={pts([p(x + 3, y + d, k), p(x + w - 3, y + d, k), p(x + w - 3, y + d, k + 4), p(x + 3, y + d, k + 4)])} fill={lit} opacity="0.75" />
          <polygon points={pts([p(x + w, y + 3, k), p(x + w, y + d - 3, k), p(x + w, y + d - 3, k + 4), p(x + w, y + 3, k + 4)])} fill={lit} opacity="0.4" />
        </g>
      ))}
    </g>
  );
}

/**
 * The big home-page scene: a floating city block with towers, a road with a delivery van,
 * parcels, coins, map pins and a floating chart panel. Drawn for a dark blue banner.
 */
export function Hero3D({ className = "" }: { className?: string }) {
  const p = iso(280, 236);
  const road = "#1e2a5a";
  return (
    <svg viewBox="0 0 560 420" className={className} aria-hidden fill="none">
      <defs>
        <radialGradient id="h3d-glow" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#7dd3fc" stopOpacity="0.55" />
          <stop offset="1" stopColor="#7dd3fc" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="h3d-panel" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0.95" />
          <stop offset="1" stopColor="#e0e7ff" stopOpacity="0.85" />
        </linearGradient>
      </defs>
      <ellipse cx="280" cy="372" rx="250" ry="44" fill="url(#h3d-glow)" />
      <g transform="translate(33.6 28.3) scale(0.88)">
      {/* platform */}
      <Box p={p} x={-130} y={-130} w={260} d={260} h={20} color="#c7d6ff" />
      {/* lawn and plaza */}
      <polygon points={pts([p(-122, 30, 20), p(-40, 30, 20), p(-40, 122, 20), p(-122, 122, 20)])} fill="#86efac" />
      <polygon points={pts([p(40, -122, 20), p(122, -122, 20), p(122, -40, 20), p(40, -40, 20)])} fill="#e9efff" />
      {/* road along X with dashes */}
      <polygon points={pts([p(-130, -14, 20.5), p(130, -14, 20.5), p(130, 14, 20.5), p(-130, 14, 20.5)])} fill={road} />
      {[-110, -70, -30, 10, 50, 90].map((x) => (
        <polygon key={x} points={pts([p(x, -1.5, 21), p(x + 20, -1.5, 21), p(x + 20, 1.5, 21), p(x, 1.5, 21)])} fill="#fef3c7" />
      ))}
      {/* road along Y */}
      <polygon points={pts([p(-14, -130, 20.5), p(14, -130, 20.5), p(14, -14, 20.5), p(-14, -14, 20.5)])} fill={road} />
      {/* back towers */}
      <Tower p={p} x={-118} y={-118} z={20} w={40} d={40} h={100} color="#3b5bdb" />
      <Tower p={p} x={-64} y={-120} z={20} w={36} d={36} h={130} color="#4c6ef5" />
      <Tower p={p} x={-118} y={-62} z={20} w={34} d={34} h={76} color="#5c7cfa" />
      <Tower p={p} x={-60} y={-66} z={20} w={30} d={30} h={96} color="#7048e8" />
      {/* towers with spheres (a nod to the city skyline) */}
      {(() => {
        const [sx, sy] = p(30, -100, 20);
        return (
          <g>
            <rect x={sx - 3} y={sy - 150} width="6" height="150" fill="#94a3b8" />
            <Ball cx={sx} cy={sy - 110} r={18} color="#38bdf8" />
            <Ball cx={sx} cy={sy - 150} r={10} color="#0ea5e9" />
            <rect x={sx + 22} y={sy - 96} width="4" height="96" fill="#94a3b8" />
            <Ball cx={sx + 24} cy={sy - 70} r={12} color="#38bdf8" />
          </g>
        );
      })()}
      {/* right side: warehouse and parcels */}
      <Box p={p} x={52} y={-112} z={20} w={64} d={58} h={44} color="#f8fafc" />
      <polygon points={pts([p(52, -112, 64), p(116, -112, 64), p(116, -54, 64), p(52, -54, 64)])} fill="#fb923c" />
      <polygon points={pts([p(70, -54, 20), p(98, -54, 20), p(98, -54, 46), p(70, -54, 46)])} fill="#334155" />
      {[[34, 36, 0, "#f59e0b"], [54, 36, 0, "#fb923c"], [34, 56, 0, "#fbbf24"], [44, 44, 18, "#f97316"]].map(([x, y, z, c], i) => (
        <Box key={i} p={p} x={x as number} y={y as number} z={20 + (z as number)} w={18} d={18} h={18} color={c as string} />
      ))}
      {/* lawn trees */}
      {[[-100, 60], [-70, 90], [-96, 104], [-60, 50]].map(([x, y], i) => {
        const [sx, sy] = p(x, y, 20);
        return (
          <g key={i}>
            <rect x={sx - 2} y={sy - 14} width="4" height="14" fill="#92400e" />
            <Ball cx={sx} cy={sy - 22} r={11} color="#22c55e" />
          </g>
        );
      })}
      {/* delivery van on the road */}
      <g>
        <Box p={p} x={40} y={-10} z={24} w={56} d={22} h={28} color="#ffffff" />
        <Box p={p} x={96} y={-10} z={24} w={18} d={22} h={18} color="#f97316" />
        <polygon points={pts([p(114, -7, 32), p(114, 9, 32), p(114, 9, 40), p(114, -7, 40)])} fill="#bae6fd" />
        <polygon points={pts([p(48, 12, 34), p(86, 12, 34), p(86, 12, 44), p(48, 12, 44)])} fill="#f97316" />
        {[[54, 12], [104, 12]].map(([x, y], i) => { const [sx, sy] = p(x, y, 24); return <g key={i}><circle cx={sx} cy={sy} r="7.5" fill="#0f172a" /><circle cx={sx} cy={sy} r="3" fill="#cbd5e1" /></g>; })}
      </g>
      {/* scooter rider on the side road */}
      {(() => {
        const [sx, sy] = p(0, -70, 20);
        return (
          <g transform={`translate(${sx - 16} ${sy - 30})`}>
            <circle cx="6" cy="26" r="5" fill="#0f172a" />
            <circle cx="28" cy="26" r="5" fill="#0f172a" />
            <path d="M4 22h22l4-12h4l-5 14" stroke="#ef4444" strokeWidth="4" strokeLinecap="round" fill="#ef4444" />
            <rect x="0" y="4" width="14" height="12" rx="2" fill="#f97316" />
            <circle cx="20" cy="2" r="5" fill="#fcd9b6" />
            <path d="M15 1a5 5 0 0 1 10 0z" fill="#facc15" />
            <path d="M18 8l2 12" stroke="#1e3a8a" strokeWidth="5" strokeLinecap="round" />
          </g>
        );
      })()}
      {/* coins on the plaza */}
      {[0, 1, 2, 3, 4, 5].map((i) => { const [sx, sy] = p(30, 104, 20); return <Cyl key={i} cx={sx} cy={sy - i * 7} r={16} h={7} color={GOLD} />; })}
      {/* pins */}
      <Pin x={170} y={236} s={1.4} color="#ef4444" />
      <Pin x={470} y={250} s={1.25} color="#22c55e" />
      <path d="M170 236 C 230 290, 380 320, 470 250" stroke="#fde68a" strokeWidth="3" strokeDasharray="3 9" strokeLinecap="round" />
      </g>
      {/* floating chart panel */}
      <g className="art-float">
        <g transform="translate(18 52) skewY(8)">
          <rect x="6" y="8" width="138" height="92" rx="14" fill="#0b1b3f" opacity="0.25" />
          <rect width="138" height="92" rx="14" fill="url(#h3d-panel)" />
          <rect x="14" y="14" width="52" height="7" rx="3.5" fill="#94a3b8" />
          {[30, 46, 36, 58, 50, 70].map((h, i) => <rect key={i} x={16 + i * 19} y={82 - h} width="11" height={h} rx="3" fill={i === 5 ? "#22c55e" : i % 2 ? "#6366f1" : "#38bdf8"} />)}
          <path d="M18 56 L40 44 L60 50 L84 30 L104 36 L126 16" stroke="#f59e0b" strokeWidth="3" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      </g>
      {/* sparkles */}
      <path d="M200 40l4 9 9 4-9 4-4 9-4-9-9-4 9-4z" fill="#fde68a" />
      <path d="M520 190l3 6 6 3-6 3-3 6-3-6-6-3 6-3z" fill="#fde68a" />
      <circle cx="60" cy="230" r="5" fill="#a5b4fc" />
      <circle cx="540" cy="120" r="4" fill="#7dd3fc" />
    </svg>
  );
}
