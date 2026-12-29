/** Shown instantly while a page's data loads, so every click answers at once. */
export default function Loading() {
  return (
    <div className="space-y-4 p-1" aria-busy="true" aria-live="polite">
      <div className="h-12 w-72 max-w-full animate-pulse rounded bg-slate-300/50" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-24 animate-pulse rounded-[5px] bg-white/80 ring-1 ring-slate-200/70 dark:bg-white/5 dark:ring-white/10" />
        ))}
      </div>
      <div className="h-72 animate-pulse rounded-[5px] bg-white/80 ring-1 ring-slate-200/70 dark:bg-white/5 dark:ring-white/10" />
    </div>
  );
}
