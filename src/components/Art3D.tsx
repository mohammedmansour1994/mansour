// Decorative artwork for the Mansour system, drawn in SVG in a clean, professional style:
// floating glass panels of a live dashboard, with gentle motion. Decorative only: aria-hidden.

/**
 * The welcome-banner artwork: glass panels of a live dashboard (revenue trend that draws itself,
 * growth figure, expense ring, delivery route with a moving parcel), tilted in 3D by CSS
 * (.hx-stage). The whole picture floats as one layer the graphics card moves, and the line and the
 * parcel move once on opening then rest: repainting the shadows on every frame kept the computer busy. Drawn for a dark blue banner.
 */
export function Hero3D({ className = "" }: { className?: string }) {
  return (
    <div className={`hx-stage ${className}`} aria-hidden>
      <div className="hx-float">
      <svg viewBox="0 0 560 420" className="hx-tilt block h-auto w-full" fill="none" direction="ltr">
        <defs>
          <linearGradient id="hx-panel" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#ffffff" stopOpacity="0.22" />
            <stop offset="1" stopColor="#ffffff" stopOpacity="0.07" />
          </linearGradient>
          <linearGradient id="hx-card" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#ffffff" />
            <stop offset="1" stopColor="#eef2ff" />
          </linearGradient>
          <linearGradient id="hx-area" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#38bdf8" stopOpacity="0.55" />
            <stop offset="1" stopColor="#38bdf8" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="hx-line" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#7dd3fc" />
            <stop offset="1" stopColor="#c4b5fd" />
          </linearGradient>
          <radialGradient id="hx-glow" cx="0.5" cy="0.5" r="0.5">
            <stop offset="0" stopColor="#60a5fa" stopOpacity="0.45" />
            <stop offset="1" stopColor="#60a5fa" stopOpacity="0" />
          </radialGradient>
          <filter id="hx-shadow" x="-20%" y="-20%" width="140%" height="160%">
            <feDropShadow dx="0" dy="14" stdDeviation="12" floodColor="#020617" floodOpacity="0.35" />
          </filter>
        </defs>

        <ellipse cx="290" cy="220" rx="250" ry="170" fill="url(#hx-glow)" />

        {/* main panel: revenue trend */}
        <g filter="url(#hx-shadow)">
          <rect x="70" y="80" width="400" height="250" rx="22" fill="url(#hx-panel)" stroke="#ffffff" strokeOpacity="0.3" />
          <circle cx="96" cy="104" r="4" fill="#ffffff" fillOpacity="0.55" />
          <circle cx="110" cy="104" r="4" fill="#ffffff" fillOpacity="0.38" />
          <circle cx="124" cy="104" r="4" fill="#ffffff" fillOpacity="0.22" />
          <rect x="96" y="126" width="110" height="9" rx="4.5" fill="#ffffff" fillOpacity="0.8" />
          <rect x="96" y="142" width="70" height="7" rx="3.5" fill="#ffffff" fillOpacity="0.38" />
          {[180, 215, 250, 285].map((y) => (
            <path key={y} d={`M96 ${y}H444`} stroke="#ffffff" strokeOpacity="0.1" />
          ))}
          <path className="hx-fade" d="M96 286 C 130 276, 150 250, 186 256 S 240 226, 272 230 S 330 196, 360 200 S 410 170, 444 160 V 306 H 96 Z" fill="url(#hx-area)" />
          <path className="hx-draw" pathLength={1} d="M96 286 C 130 276, 150 250, 186 256 S 240 226, 272 230 S 330 196, 360 200 S 410 170, 444 160" stroke="url(#hx-line)" strokeWidth="3.5" strokeLinecap="round" />
          <circle className="hx-pulse" cx="444" cy="160" r="7" fill="#ffffff" stroke="#38bdf8" strokeWidth="3" />
          {[0, 1, 2, 3, 4, 5, 6].map((i) => (
            <rect key={i} x={104 + i * 50} y="314" width="22" height="5" rx="2.5" fill="#ffffff" fillOpacity="0.3" />
          ))}
        </g>

        {/* growth card */}
        <g filter="url(#hx-shadow)">
          <g transform="translate(18 34)">
            <rect width="150" height="84" rx="16" fill="url(#hx-card)" />
            <rect x="14" y="14" width="30" height="30" rx="9" fill="#dcfce7" />
            <path d="M22 35l7-7 5 5 6-8M35 25h5v5" stroke="#16a34a" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
            <rect x="54" y="18" width="70" height="7" rx="3.5" fill="#cbd5e1" />
            <text x="54" y="44" fill="#0b1b3f" fontSize="17" fontWeight="800" fontFamily="system-ui, sans-serif">+18.5%</text>
            {[18, 26, 22, 34, 30, 42].map((h, i) => (
              <rect key={i} x={16 + i * 21} y={76 - h * 0.6} width="12" height={h * 0.6} rx="3" fill={i === 5 ? "#22c55e" : "#c7d2fe"} />
            ))}
          </g>
        </g>

        {/* expense ring */}
        <g filter="url(#hx-shadow)">
          <g transform="translate(30 286)">
            <rect width="132" height="104" rx="16" fill="url(#hx-card)" />
            <g transform="translate(40 52) rotate(-90)">
              <circle r="25" stroke="#e2e8f0" strokeWidth="9" />
              <circle r="25" stroke="#2563eb" strokeWidth="9" strokeDasharray="85 157" strokeLinecap="round" />
              <circle r="25" stroke="#f59e0b" strokeWidth="9" strokeDasharray="30 157" strokeDashoffset="-92" strokeLinecap="round" />
              <circle r="25" stroke="#8b5cf6" strokeWidth="9" strokeDasharray="22 157" strokeDashoffset="-128" strokeLinecap="round" />
            </g>
            <rect x="80" y="30" width="38" height="6" rx="3" fill="#bfdbfe" />
            <rect x="80" y="46" width="30" height="6" rx="3" fill="#fde68a" />
            <rect x="80" y="62" width="24" height="6" rx="3" fill="#ddd6fe" />
          </g>
        </g>

        {/* delivery route card with a moving parcel */}
        <g filter="url(#hx-shadow)">
          <g transform="translate(392 238)">
            <rect width="150" height="120" rx="16" fill="url(#hx-card)" />
            <rect x="10" y="10" width="130" height="74" rx="10" fill="#eff6ff" />
            <path d="M10 46H140M56 10V84M104 10V84" stroke="#dbeafe" strokeWidth="5" />
            <path id="hx-route" d="M28 70 C 50 64, 52 34, 80 38 S 110 24, 122 26" stroke="#2563eb" strokeWidth="3" strokeLinecap="round" strokeDasharray="1 7" />
            <circle cx="28" cy="70" r="6" fill="#2563eb" />
            <circle cx="28" cy="70" r="2.4" fill="#ffffff" />
            <path d="M122 32c-5-6-8-10-8-13a8 8 0 1 1 16 0c0 3-3 7-8 13z" fill="#ef4444" />
            <circle cx="122" cy="19" r="3" fill="#ffffff" />
            <g className="hx-move">
              <rect x="-6" y="-6" width="12" height="12" rx="3" fill="#f59e0b" stroke="#ffffff" strokeWidth="2" />
              <animateMotion dur="5s" repeatCount="2" fill="freeze" path="M28 70 C 50 64, 52 34, 80 38 S 110 24, 122 26" />
            </g>
            <rect x="14" y="96" width="62" height="7" rx="3.5" fill="#cbd5e1" />
            <rect x="104" y="92" width="34" height="16" rx="8" fill="#dcfce7" />
            <circle className="hx-pulse" cx="113" cy="100" r="3" fill="#16a34a" />
          </g>
        </g>

        {/* notification pill */}
        <g filter="url(#hx-shadow)">
          <g transform="translate(372 30)">
            <rect width="168" height="44" rx="22" fill="url(#hx-card)" />
            <circle cx="24" cy="22" r="13" fill="#e0e7ff" />
            <path d="M18 23l4 4 8-9" stroke="#4f46e5" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
            <rect x="46" y="14" width="96" height="7" rx="3.5" fill="#cbd5e1" />
            <rect x="46" y="26" width="64" height="6" rx="3" fill="#e2e8f0" />
          </g>
        </g>
      </svg>
      </div>
    </div>
  );
}

/** Shown when a table has no rows yet: an empty tray in a soft circle. */
export function EmptyBox({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 160 120" className={className} aria-hidden fill="none">
      <circle cx="80" cy="58" r="44" fill="#eef2ff" />
      <path d="M52 62l10-22h36l10 22v18a4 4 0 0 1-4 4H56a4 4 0 0 1-4-4z" fill="#ffffff" stroke="#6366f1" strokeWidth="3" strokeLinejoin="round" />
      <path d="M52 62h16l4 8h16l4-8h16" stroke="#6366f1" strokeWidth="3" strokeLinejoin="round" />
    </svg>
  );
}
