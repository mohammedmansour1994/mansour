import { Logo } from "./Logo";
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
 * The company logo: the Mansour "M" route mark (same as the app icon) beside the name
 * «شركة منصور» and "MANSOUR COMPANY" in spaced capitals. Drawn for dark backgrounds.
 */
export function BrandLockup({ name = "شركة منصور", product = "", className = "", size = "md", logo, sub }: { name?: string; product?: string; className?: string; size?: "sm" | "md"; logo?: string | null; sub?: string }) {
  const sm = size === "sm";
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      {logo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={logo} alt="" className={`${sm ? "h-10 w-10" : "h-12 w-12"} shrink-0 rounded-xl object-contain drop-shadow-[0_6px_12px_rgb(0_0_0/0.35)]`} />
      ) : (
        <Logo className={`${sm ? "h-10 w-10" : "h-12 w-12"} shrink-0 drop-shadow-[0_6px_12px_rgb(0_0_0/0.35)]`} />
      )}
      <span className="flex flex-col leading-none">
        <span className={`font-black tracking-tight text-white ${sm ? (sub ? "text-[14.5px] leading-tight" : "text-[19px]") : "text-[24px]"}`}>
          {name}
          {product && <span className="ms-1.5 text-amber-300">{product}</span>}
        </span>
        {sub ? (
          <span className="mt-1.5 text-[9.5px] font-semibold text-amber-200/90">{sub}</span>
        ) : (
          <span className={`mt-1 font-bold uppercase text-amber-200/90 ${sm ? "text-[8.5px] tracking-[0.28em]" : "text-[10px] tracking-[0.32em]"}`} dir="ltr">
            Mansour Company
          </span>
        )}
      </span>
    </span>
  );
}
