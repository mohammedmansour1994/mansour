/**
 * Personal mark of the system's designer, Mohammed Mansour: an original monogram
 * (two linked "M" peaks inside a faceted gem) in midnight indigo and gold.
 */
export function DesignerLogo({ className = "h-10 w-10" }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} role="img" aria-label="Mohammed Mansour">
      <defs>
        <linearGradient id="mm-bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#1e1b6b" />
          <stop offset="1" stopColor="#0a0c2b" />
        </linearGradient>
        <linearGradient id="mm-gold" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffe29a" />
          <stop offset="0.5" stopColor="#f5b83d" />
          <stop offset="1" stopColor="#c7861a" />
        </linearGradient>
      </defs>
      {/* faceted gem */}
      <path d="M32 2 58 17v30L32 62 6 47V17z" fill="url(#mm-bg)" />
      <path d="M32 2 58 17v30L32 62 6 47V17z" fill="none" stroke="url(#mm-gold)" strokeWidth="2.2" />
      <path d="M32 2v8M58 17l-7 4M6 17l7 4M32 62v-8M58 47l-7-4M6 47l7-4" stroke="#f5b83d" strokeOpacity="0.45" strokeWidth="1.2" />
      {/* linked double M */}
      <path
        d="M13 43V22l9.5 13L32 22l9.5 13L51 22v21"
        fill="none"
        stroke="url(#mm-gold)"
        strokeWidth="4.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="32" cy="45" r="2.4" fill="#f5b83d" />
    </svg>
  );
}

/** Logo plus name and role, used in the footer and on the login page. */
export function DesignerCredit({
  name,
  role,
  tone = "light",
  className = "",
}: {
  name: string;
  role: string;
  tone?: "light" | "dark";
  className?: string;
}) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <DesignerLogo className="h-9 w-9 shrink-0 drop-shadow-md" />
      <span className="leading-tight text-start">
        <span className={`block text-[13px] font-extrabold tracking-wide ${tone === "dark" ? "text-white" : "text-slate-800"}`}>{name}</span>
        <span className={`block text-[10.5px] font-medium ${tone === "dark" ? "text-amber-200/80" : "text-amber-700"}`}>{role}</span>
      </span>
    </span>
  );
}

/**
 * The system's wordmark: Mohammed Mansour's gem, a blue "منصور" plate with one sweeping
 * rounded corner (an original shape), and "ERP".
 */
export function BrandLockup({ name = "شركة منصور", product = "", className = "", size = "md" }: { name?: string; product?: string; className?: string; size?: "sm" | "md" }) {
  const sm = size === "sm";
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <DesignerLogo className={sm ? "h-9 w-9 shrink-0" : "h-11 w-11 shrink-0"} />
      <span
        className={`relative inline-grid place-items-center rounded-[6px] rounded-ee-[22px] rounded-ss-[22px] bg-gradient-to-br from-[#3aa0ff] via-[#1a73e8] to-[#0b4fc0] font-black leading-none text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.35),0_4px_12px_-4px_rgb(0_0_0/0.5)] ${sm ? "h-9 px-3 text-[19px]" : "h-11 px-4 text-[23px]"}`}
      >
        {name}
      </span>
      {product && <span className={`font-extrabold tracking-wide text-white ${sm ? "text-[18px]" : "text-[22px]"}`}>{product}</span>}
    </span>
  );
}
