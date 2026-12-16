import type { Partner } from "@/lib/branding";

/** A partner's / platform's logo on a white tile, or its name in its brand colour when no logo was uploaded. */
export function PartnerLogo({ p, lang = "ar", size = "md", className = "" }: { p: Partner; lang?: "ar" | "en"; size?: "sm" | "md" | "lg"; className?: string }) {
  const name = lang === "en" ? p.name_en || p.name : p.name;
  const h = size === "sm" ? "h-7" : size === "lg" ? "h-14" : "h-10";
  const color = p.color || "#4f46e5";
  if (p.logo)
    return (
      <span className={`inline-flex ${h} items-center justify-center rounded-xl bg-white px-3 ring-1 ring-slate-200/80 ${className}`} title={name}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={p.logo} alt={name} className="max-h-[70%] max-w-[7.5rem] object-contain" />
      </span>
    );
  return (
    <span className={`inline-flex ${h} items-center gap-2 rounded-xl bg-white px-3 text-sm font-bold ring-1 ring-slate-200/80 ${className}`} title={name}>
      <span className="grid h-[60%] aspect-square place-items-center rounded-lg text-[0.7em] font-extrabold text-white" style={{ background: color }}>
        {(p.name_en || p.name).trim()[0]?.toUpperCase()}
      </span>
      <span style={{ color: color === "#ffd000" ? "#a07c00" : color }}>{name}</span>
    </span>
  );
}
