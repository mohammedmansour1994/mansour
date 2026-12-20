/**
 * Mansour mark: a white "M" drawn as a delivery route on a deep blue-violet tile,
 * with a gold start point and a gold arrow where the route arrives. Same design as the app icon.
 */
export function Logo({ className = "h-10 w-10", mono = false }: { className?: string; mono?: boolean }) {
  const p = mono ? "lm-mono-" : "lm-";
  const M = "M14 33.5V15l10 11.5L34 15v17.5";
  return (
    <svg viewBox="0 0 48 48" className={className} role="img" aria-label="Mansour">
      <defs>
        <linearGradient id={`${p}bg`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={mono ? "currentColor" : "#1e4fd8"} />
          <stop offset="0.55" stopColor={mono ? "currentColor" : "#2b2fb8"} />
          <stop offset="1" stopColor={mono ? "currentColor" : "#6a2fd6"} />
        </linearGradient>
        <radialGradient id={`${p}glow`} cx="0.25" cy="0.15" r="0.8">
          <stop offset="0" stopColor="#7dd3fc" stopOpacity={mono ? 0 : 0.55} />
          <stop offset="1" stopColor="#7dd3fc" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${p}m`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#dbe4ff" />
        </linearGradient>
        <linearGradient id={`${p}gold`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffe29a" />
          <stop offset="1" stopColor="#f59e0b" />
        </linearGradient>
      </defs>
      <rect width="48" height="48" rx="12" fill={`url(#${p}bg)`} />
      <rect width="48" height="48" rx="12" fill={`url(#${p}glow)`} />
      <path d="M12 0H36A12 12 0 0 1 48 12V18C34 24 14 22 0 15V12A12 12 0 0 1 12 0z" fill="#fff" fillOpacity="0.14" />
      <path d={M} transform="translate(0 1.6)" fill="none" stroke="#120b5c" strokeOpacity="0.55" strokeWidth="5.4" strokeLinecap="round" strokeLinejoin="round" />
      <path d={M} fill="none" stroke={`url(#${p}m)`} strokeWidth="5.4" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="14" cy="38.4" r="3.3" fill={`url(#${p}gold)`} />
      <path d="M29.4 31.4 34 36l4.6-4.6" fill="none" stroke={`url(#${p}gold)`} strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
