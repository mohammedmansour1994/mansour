// Original vector illustrations for the Sumou system (no external images).
// They are decorative: aria-hidden, and they scale with their container.
import type { ModuleKey } from "@/lib/theme";

/** City at dusk, a delivery rider on a scooter, location pins and a dashed route. */
export function DeliveryScene({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 520 300" className={className} aria-hidden fill="none">
      <defs>
        <linearGradient id="ds-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0.18" />
          <stop offset="1" stopColor="#ffffff" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="ds-sun" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffd27a" />
          <stop offset="1" stopColor="#f5b83d" />
        </linearGradient>
        <linearGradient id="ds-box" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ff8a73" />
          <stop offset="1" stopColor="#ff5a40" />
        </linearGradient>
        <linearGradient id="ds-body" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#a5b4fc" />
          <stop offset="1" stopColor="#0e9f87" />
        </linearGradient>
      </defs>
      {/* sun */}
      <circle cx="400" cy="78" r="44" fill="url(#ds-sun)" opacity="0.9" />
      <circle cx="400" cy="78" r="64" stroke="#ffd27a" strokeOpacity="0.25" strokeWidth="2" />
      {/* skyline back */}
      <g fill="#ffffff" fillOpacity="0.08">
        <rect x="20" y="120" width="44" height="120" rx="4" />
        <rect x="70" y="90" width="34" height="150" rx="4" />
        <rect x="110" y="140" width="50" height="100" rx="4" />
        <rect x="300" y="110" width="40" height="130" rx="4" />
        <rect x="346" y="135" width="56" height="105" rx="4" />
        <rect x="440" y="100" width="36" height="140" rx="4" />
        <rect x="480" y="150" width="40" height="90" rx="4" />
        {/* tower */}
        <path d="M222 240V70l14-24 14 24v170z" />
        <circle cx="236" cy="96" r="12" />
      </g>
      {/* skyline windows */}
      <g fill="#ffd27a" fillOpacity="0.55">
        {[0, 1, 2, 3, 4].map((r) => [0, 1].map((c) => <rect key={`a${r}${c}`} x={78 + c * 13} y={104 + r * 22} width="6" height="9" rx="1" />))}
        {[0, 1, 2, 3].map((r) => [0, 1].map((c) => <rect key={`b${r}${c}`} x={448 + c * 13} y={114 + r * 24} width="6" height="9" rx="1" />))}
        {[0, 1, 2].map((r) => [0, 1, 2].map((c) => <rect key={`c${r}${c}`} x={354 + c * 15} y={150 + r * 22} width="6" height="9" rx="1" />))}
      </g>
      {/* road */}
      <path d="M0 252h520v48H0z" fill="#000" fillOpacity="0.18" />
      <path d="M0 274h520" stroke="#fff" strokeOpacity="0.35" strokeWidth="3" strokeDasharray="18 16" />
      {/* route + pins */}
      <path d="M40 210 C 120 150, 170 230, 250 170 S 380 120, 470 160" stroke="#fff" strokeOpacity="0.7" strokeWidth="2.5" strokeDasharray="2 9" strokeLinecap="round" />
      <g>
        <path d="M40 214c-9-11-14-19-14-25a14 14 0 1 1 28 0c0 6-5 14-14 25z" fill="#a5b4fc" />
        <circle cx="40" cy="189" r="5" fill="#0d1033" />
      </g>
      <g>
        <path d="M470 164c-11-13-17-22-17-30a17 17 0 1 1 34 0c0 8-6 17-17 30z" fill="url(#ds-sun)" />
        <circle cx="470" cy="134" r="6" fill="#fff" />
      </g>
      {/* scooter + rider */}
      <g transform="translate(190 168)">
        <ellipse cx="70" cy="88" rx="78" ry="7" fill="#000" fillOpacity="0.25" />
        {/* wheels */}
        <circle cx="20" cy="72" r="16" fill="#0d1033" stroke="#eef0ff" strokeWidth="4" />
        <circle cx="122" cy="72" r="16" fill="#0d1033" stroke="#eef0ff" strokeWidth="4" />
        {/* body */}
        <path d="M8 62c6-22 30-28 52-26h40l18-30h10l-16 34c12 6 20 16 22 30H96c-4-12-14-18-28-18H40c-14 0-22 6-26 10z" fill="url(#ds-body)" />
        <path d="M112 6h20" stroke="#eef0ff" strokeWidth="5" strokeLinecap="round" />
        {/* delivery box */}
        <rect x="4" y="2" width="50" height="40" rx="7" fill="url(#ds-box)" />
        <path d="M4 16h50" stroke="#fff" strokeOpacity="0.5" strokeWidth="2" />
        <path d="M22 26c3-5 11-5 14 0" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
        {/* rider */}
        <path d="M66 38c0-18 8-30 20-32l14 30-8 4z" fill="#fde2c8" opacity="0" />
        <path d="M62 40l8-30c2-7 10-10 16-6l10 8-6 30z" fill="#1e3a5f" />
        <path d="M88 14l22 10" stroke="#1e3a5f" strokeWidth="8" strokeLinecap="round" />
        <circle cx="80" cy="-4" r="13" fill="#fde2c8" />
        <path d="M66 -6a14 14 0 0 1 28 0v3H66z" fill="#f5b83d" />
        <path d="M92 -3h8" stroke="#f5b83d" strokeWidth="4" strokeLinecap="round" />
        <path d="M68 44l-6 22h10l8-18z" fill="#1e3a5f" />
      </g>
      {/* speed lines */}
      <g stroke="#fff" strokeOpacity="0.5" strokeWidth="3" strokeLinecap="round">
        <path d="M150 196h26" />
        <path d="M140 212h30" />
        <path d="M156 228h20" />
      </g>
    </svg>
  );
}

/** A small scene per workspace, drawn in white on the coloured page banner. */
export function ModuleArt({ module, className = "" }: { module: ModuleKey; className?: string }) {
  const W = "#ffffff";
  const common = { className, viewBox: "0 0 220 120", fill: "none", "aria-hidden": true } as const;
  switch (module) {
    case "finance":
      return (
        <svg {...common}>
          <g fill={W}>
            <rect x="20" y="70" width="18" height="36" rx="4" fillOpacity="0.35" />
            <rect x="46" y="56" width="18" height="50" rx="4" fillOpacity="0.5" />
            <rect x="72" y="40" width="18" height="66" rx="4" fillOpacity="0.65" />
            <rect x="98" y="24" width="18" height="82" rx="4" fillOpacity="0.85" />
          </g>
          <path d="M20 62 L55 46 L80 50 L118 16" stroke="#ffd27a" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M106 14h13v13" stroke="#ffd27a" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
          {[0, 1, 2, 3].map((i) => (
            <g key={i}>
              <ellipse cx="170" cy={100 - i * 11} rx="30" ry="9" fill="#ffd27a" />
              <ellipse cx="170" cy={97 - i * 11} rx="30" ry="9" fill="#ffe7ad" />
            </g>
          ))}
          <text x="162" y="68" fill="#b7791f" fontSize="13" fontWeight="800">KD</text>
        </svg>
      );
    case "hr":
      return (
        <svg {...common}>
          {[0, 1, 2].map((i) => (
            <g key={i} transform={`translate(${18 + i * 64} ${i === 1 ? 6 : 20})`}>
              <rect width="56" height="80" rx="12" fill={W} fillOpacity={i === 1 ? 0.95 : 0.55} />
              <circle cx="28" cy="30" r="12" fill={i === 1 ? "#818cf8" : "#c7d2fe"} />
              <path d="M10 66c2-12 10-18 18-18s16 6 18 18" fill={i === 1 ? "#4f46e5" : "#a5b4fc"} />
            </g>
          ))}
          <circle cx="196" cy="24" r="12" fill="#34d399" />
          <path d="M190 24l4 4 8-8" stroke={W} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case "fleet":
      return (
        <svg {...common}>
          <path d="M0 104h220" stroke={W} strokeOpacity="0.4" strokeWidth="3" strokeDasharray="14 10" />
          <g transform="translate(36 30)">
            <path d="M10 50l14-30c3-6 8-9 15-9h54c7 0 12 3 15 9l14 30v18H10z" fill={W} />
            <path d="M32 24h66l10 22H22z" fill="#99f6e4" />
            <rect x="10" y="48" width="112" height="14" rx="4" fill="#2dd4bf" />
            <circle cx="34" cy="68" r="12" fill="#134e4a" stroke={W} strokeWidth="4" />
            <circle cx="98" cy="68" r="12" fill="#134e4a" stroke={W} strokeWidth="4" />
            <rect x="112" y="44" width="10" height="6" rx="2" fill="#ffd27a" />
          </g>
          <path d="M196 20c-8-10-12-16-12-21a12 12 0 1 1 24 0c0 5-4 11-12 21z" transform="translate(0 30)" fill="#ffd27a" />
        </svg>
      );
    case "operations":
      return (
        <svg {...common}>
          <path d="M20 96 C 60 20, 100 110, 140 50 S 190 20, 204 30" stroke={W} strokeOpacity="0.8" strokeWidth="3" strokeDasharray="3 8" strokeLinecap="round" />
          {[
            [20, 96, "#c084fc"],
            [140, 50, "#ffd27a"],
            [204, 30, "#34d399"],
          ].map(([x, y, c]) => (
            <g key={`${x}`} transform={`translate(${Number(x) - 12} ${Number(y) - 30})`}>
              <path d="M12 30C4 20 0 14 0 9a12 12 0 1 1 24 0c0 5-4 11-12 21z" fill={String(c)} />
              <circle cx="12" cy="9" r="4" fill={W} />
            </g>
          ))}
          <g transform="translate(60 16)">
            <circle cx="14" cy="14" r="14" fill={W} fillOpacity="0.9" />
            <circle cx="14" cy="11" r="5" fill="#7c3aed" />
            <path d="M5 23c2-5 5-7 9-7s7 2 9 7" fill="#7c3aed" />
          </g>
        </svg>
      );
    case "documents":
      return (
        <svg {...common}>
          <rect x="60" y="20" width="70" height="90" rx="10" fill={W} fillOpacity="0.45" transform="rotate(-8 95 65)" />
          <rect x="80" y="12" width="70" height="92" rx="10" fill={W} />
          <g fill="#fda4af">
            <rect x="92" y="30" width="46" height="6" rx="3" />
            <rect x="92" y="44" width="36" height="6" rx="3" />
            <rect x="92" y="58" width="42" height="6" rx="3" />
          </g>
          <circle cx="150" cy="88" r="18" fill="#ffd27a" />
          <path d="M150 78v10l7 5" stroke="#881337" strokeWidth="3" strokeLinecap="round" />
        </svg>
      );
    case "admin":
      return (
        <svg {...common}>
          <path d="M110 10l40 14v30c0 28-18 46-40 56-22-10-40-28-40-56V24z" fill={W} fillOpacity="0.9" />
          <path d="M94 58l11 11 22-24" stroke="#334155" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="40" cy="40" r="16" stroke={W} strokeOpacity="0.6" strokeWidth="6" strokeDasharray="6 5" />
          <circle cx="182" cy="82" r="12" stroke={W} strokeOpacity="0.6" strokeWidth="5" strokeDasharray="5 4" />
        </svg>
      );
    default:
      return (
        <svg {...common}>
          <g transform="translate(40 18) scale(0.75)">
            <circle cx="20" cy="104" r="16" fill="#0d1033" stroke={W} strokeWidth="4" />
            <circle cx="122" cy="104" r="16" fill="#0d1033" stroke={W} strokeWidth="4" />
            <path d="M8 94c6-22 30-28 52-26h40l18-30h10l-16 34c12 6 20 16 22 30H96c-4-12-14-18-28-18H40c-14 0-22 6-26 10z" fill={W} />
            <rect x="4" y="34" width="50" height="40" rx="7" fill="#f5b83d" />
            <circle cx="80" cy="28" r="13" fill="#fde2c8" />
            <path d="M62 72l8-30c2-7 10-10 16-6l10 8-6 30z" fill="#1e3a5f" />
          </g>
        </svg>
      );
  }
}

/** Soft dotted texture for coloured surfaces. */
export function Dots({ className = "" }: { className?: string }) {
  return (
    <svg className={className} aria-hidden>
      <defs>
        <pattern id="sumou-dots" width="18" height="18" patternUnits="userSpaceOnUse">
          <circle cx="2" cy="2" r="1.4" fill="#fff" />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill="url(#sumou-dots)" />
    </svg>
  );
}

/** A calm Kuwait City skyline with the three towers by the sea, drawn in soft blues. */
export function KuwaitSkyline({ className = "" }: { className?: string }) {
  const b = [
    [8, 70, 18], [30, 52, 16], [50, 84, 22], [76, 60, 14], [94, 96, 20], [118, 66, 18], [140, 110, 16],
    [214, 78, 18], [236, 58, 14], [254, 120, 22], [280, 88, 16], [300, 66, 20], [324, 100, 14], [342, 74, 18], [364, 54, 16],
  ];
  return (
    <svg viewBox="0 0 400 220" className={className} aria-hidden>
      <defs>
        <linearGradient id="kw-b" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#9cc3f5" />
          <stop offset="1" stopColor="#5f95dc" />
        </linearGradient>
        <linearGradient id="kw-sea" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#4f8ad8" stopOpacity="0.55" />
          <stop offset="1" stopColor="#2f6cc4" stopOpacity="0.15" />
        </linearGradient>
        <linearGradient id="kw-sph" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#2f78d0" />
          <stop offset="1" stopColor="#123f86" />
        </linearGradient>
      </defs>
      {b.map(([x, hgt, w], i) => (
        <g key={i} opacity={0.55 + (i % 3) * 0.15}>
          <rect x={x} y={190 - hgt} width={w} height={hgt} rx="1.5" fill="url(#kw-b)" />
          {Array.from({ length: Math.floor(hgt / 12) }).map((_, j) => (
            <rect key={j} x={x + 3} y={190 - hgt + 6 + j * 12} width={w - 6} height="2" fill="#e8f1fd" opacity="0.7" />
          ))}
        </g>
      ))}
      {/* the three towers */}
      <g>
        <polygon points="180,8 183,8 186,190 177,190" fill="#cfd9e6" />
        <circle cx="181.5" cy="92" r="17" fill="url(#kw-sph)" />
        <circle cx="181.5" cy="56" r="10" fill="url(#kw-sph)" />
        <g fill="#7fb0ec" opacity="0.6">
          {[-10, -4, 2, 8].map((d) => <rect key={d} x={181.5 + d - 1} y="80" width="2" height="24" rx="1" />)}
        </g>
        <polygon points="198,62 200,62 203,190 195,190" fill="#cfd9e6" />
        <circle cx="199" cy="120" r="12" fill="url(#kw-sph)" />
        <polygon points="164,118 165.5,118 167,190 162.5,190" fill="#dbe3ee" />
      </g>
      <rect x="0" y="188" width="400" height="32" fill="url(#kw-sea)" />
      <path d="M0 200 Q50 196 100 200 T200 200 T300 200 T400 200" stroke="#ffffff" strokeOpacity="0.5" fill="none" />
    </svg>
  );
}
