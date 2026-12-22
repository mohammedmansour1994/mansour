import { getBranding } from "@/lib/branding";
import { Logo } from "./Logo";

/** A company's own logo: the uploaded one, the built-in one, or the Mansour mark. */
export async function CompanyLogo({ id, className = "h-12 w-12" }: { id: string; className?: string }) {
  const src = (await getBranding()).companyLogo.get(id);
  // eslint-disable-next-line @next/next/no-img-element
  return src ? <img src={src} alt="" className={`${className} rounded-[24%] object-contain`} /> : <Logo className={className} />;
}
