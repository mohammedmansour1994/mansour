/** Round photo of a person, or their initials on a brand gradient when there is no photo. */
export function Avatar({ name, src, size = 40, className = "" }: { name: string; src?: string | null; size?: number; className?: string }) {
  const initials = name.trim().split(/\s+/).slice(0, 2).map((w) => w[0] ?? "").join("");
  const style = { width: size, height: size, fontSize: Math.max(10, Math.round(size * 0.36)) };
  if (src)
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={src} alt={name} style={style} className={`shrink-0 rounded-full object-cover ring-2 ring-white ${className}`} />
    );
  return (
    <span style={style} className={`grid shrink-0 place-items-center rounded-full bg-gradient-to-br from-brand to-ink font-semibold text-white ring-2 ring-white ${className}`}>
      {initials || "?"}
    </span>
  );
}
