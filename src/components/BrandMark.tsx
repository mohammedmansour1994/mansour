import { getBranding } from "@/lib/branding";
import { Logo } from "./Logo";

/** The company's uploaded logo (or the parent company's), falling back to the Mansour mark. */
export async function BrandMark({ companyId, className = "h-12 w-12" }: { companyId?: string | null; className?: string }) {
  const b = await getBranding();
  const src = (companyId ? b.companyLogo.get(companyId) : null) ?? b.parentLogo;
  // eslint-disable-next-line @next/next/no-img-element
  return src ? <img src={src} alt="" className={`${className} rounded-xl object-contain`} /> : <Logo className={className} />;
}
