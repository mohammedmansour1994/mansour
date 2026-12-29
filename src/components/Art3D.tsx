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
