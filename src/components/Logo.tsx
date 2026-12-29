import { GROUP_LOGO } from "./DesignerMark";

/** The group's mark, used wherever a company has no logo of its own. */
export function Logo({ className = "h-10 w-10" }: { className?: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={GROUP_LOGO} alt="" className={`${className} object-contain`} />;
}
