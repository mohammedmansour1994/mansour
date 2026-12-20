/**
 * A stylised glimpse of the signed-in dashboard for the sign-in page.
 * Abstract shapes only: no real figures or names are shown before sign-in.
 */
export function DashboardPreview({ className = "" }: { className?: string }) {
  const bars = [38, 52, 44, 61, 57, 70, 66, 78, 72, 86, 81, 94];
  const kpis = [
    { from: "#34d399", to: "#059669", line: "M0 22 L14 18 L28 20 L42 12 L56 14 L70 6" },
    { from: "#60a5fa", to: "#1d4ed8", line: "M0 20 L14 21 L28 14 L42 16 L56 9 L70 4" },
    { from: "#a78bfa", to: "#6d28d9", line: "M0 18 L14 22 L28 15 L42 17 L56 10 L70 8" },
  ];
  return (
    <div aria-hidden className={`relative ${className}`}>
      <div className="pointer-events-none absolute -inset-6 rounded-[36px] bg-[#1a73e8]/25 blur-3xl" />
      <div className="relative overflow-hidden rounded-[22px] border border-white/15 bg-white/[0.07] shadow-[0_30px_70px_-25px_rgb(0_0_0/0.7)] backdrop-blur-md">
        {/* window bar */}
        <div className="flex items-center gap-1.5 border-b border-white/10 px-4 py-2.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[#ff5f57]" />
          <span className="h-2.5 w-2.5 rounded-full bg-[#febc2e]" />
          <span className="h-2.5 w-2.5 rounded-full bg-[#28c840]" />
          <span className="mx-auto h-4 w-40 rounded-full bg-white/10" />
        </div>
        <div className="flex">
          {/* mini side menu */}
          <div className="w-[22%] space-y-2.5 bg-[#081b3f]/70 p-3">
            <div className="h-5 rounded-md bg-gradient-to-l from-[#1a73e8] to-[#2c8af5]" />
            {[70, 85, 60, 78, 66, 72].map((w, i) => (
              <div key={i} className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-white/25" />
                <span className="h-2 rounded-full bg-white/15" style={{ width: `${w}%` }} />
              </div>
            ))}
          </div>
          {/* content */}
          <div className="flex-1 space-y-3 p-3.5">
            <div className="grid grid-cols-3 gap-2.5">
              {kpis.map((k, i) => (
                <div key={i} className="rounded-xl bg-white/[0.08] p-2.5 ring-1 ring-white/10">
                  <div className="flex items-center gap-2">
                    <span className="h-6 w-6 rounded-lg" style={{ background: `linear-gradient(135deg, ${k.from}, ${k.to})` }} />
                    <div className="flex-1 space-y-1">
                      <div className="h-1.5 w-3/5 rounded-full bg-white/25" />
                      <div className="h-2.5 w-4/5 rounded-full bg-white/60" />
                    </div>
                  </div>
                  <svg viewBox="0 0 70 26" className="mt-2 h-5 w-full" preserveAspectRatio="none">
                    <path d={k.line} fill="none" stroke={k.from} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </div>
              ))}
            </div>
            <div className="grid grid-cols-[1.6fr_1fr] gap-2.5">
              <div className="rounded-xl bg-white/[0.08] p-3 ring-1 ring-white/10">
                <div className="mb-3 h-2 w-1/3 rounded-full bg-white/40" />
                <div dir="ltr" className="flex h-[78px] items-end gap-[5px]">
                  {bars.map((h, i) => (
                    <span key={i} className="flex-1 rounded-t-[3px] bg-gradient-to-t from-[#1a73e8] to-[#5aa9ff]" style={{ height: `${h}%`, opacity: 0.55 + i * 0.035 }} />
                  ))}
                </div>
              </div>
              <div className="grid place-items-center rounded-xl bg-white/[0.08] p-3 ring-1 ring-white/10">
                <svg viewBox="0 0 42 42" className="h-[84px] w-[84px] -rotate-90">
                  <circle cx="21" cy="21" r="15.9" fill="none" stroke="#1a73e8" strokeWidth="6" strokeDasharray="54 46" />
                  <circle cx="21" cy="21" r="15.9" fill="none" stroke="#f5b83d" strokeWidth="6" strokeDasharray="12 88" strokeDashoffset="-54" />
                  <circle cx="21" cy="21" r="15.9" fill="none" stroke="#34d399" strokeWidth="6" strokeDasharray="12 88" strokeDashoffset="-66" />
                  <circle cx="21" cy="21" r="15.9" fill="none" stroke="#a78bfa" strokeWidth="6" strokeDasharray="22 78" strokeDashoffset="-78" />
                </svg>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
