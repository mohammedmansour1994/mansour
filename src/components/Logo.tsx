/** Mansour mark: an "S" drawn as a delivery route — a path that leaves one point and arrives at another. */
export function Logo({ className = "h-10 w-10", mono = false }: { className?: string; mono?: boolean }) {
  const id = mono ? "sm-mono" : "sm-grad";
  return (
    <svg viewBox="0 0 48 48" className={className} role="img" aria-label="Mansour">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={mono ? "currentColor" : "#19b59a"} />
          <stop offset="1" stopColor={mono ? "currentColor" : "#0b5e52"} />
        </linearGradient>
      </defs>
      <rect width="48" height="48" rx="13" fill={`url(#${id})`} />
      <path
        d="M33 14.5H20.5a5.75 5.75 0 0 0 0 11.5h7a5.75 5.75 0 0 1 0 11.5H14"
        fill="none"
        stroke="#fff"
        strokeWidth="4.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="35.5" cy="14.5" r="3.4" fill="#ff6f59" />
      <path d="M15.5 33.2 11 37.5l4.5 4.3" fill="none" stroke="#fff" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
