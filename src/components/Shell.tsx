"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useMemo, useState, type ReactNode } from "react";
import type { NavModule } from "@/lib/nav";
import { Icon, Icon3D } from "./Icon";
import { Logo } from "./Logo";
import { Avatar } from "./Avatar";
import { BrandLockup, DesignerCredit } from "./DesignerMark";
import { NotificationBell } from "./NotificationBell";

export type { NavItem, NavSection, NavModule } from "@/lib/nav";

/** One entry of the side menu. `match` lists the paths that light it up. */
export type SideItem = { href: string; label: string; icon: string; chevron?: boolean; badge?: number; match: string[] };

function matches(path: string, href: string) {
  const h = href.split("?")[0];
  if (h === "/") return path === "/";
  return path === h || path.startsWith(h + "/");
}

/**
 * App frame after the reference design: a navy side menu with the brand plate on top,
 * a light header over a sky background (search pill, bell, messages, help, avatar),
 * and inside a section, its pages as a strip of tabs.
 */
/** Colours of the 3D tiles in the side menu, one pair (light, deep) per entry in turn. */
const TILE: [string, string][] = [
  ["#60a5fa", "#2563eb"], ["#34d399", "#059669"], ["#a78bfa", "#7c3aed"], ["#fb923c", "#ea580c"], ["#f472b6", "#db2777"],
  ["#22d3ee", "#0891b2"], ["#facc15", "#ca8a04"], ["#818cf8", "#4f46e5"], ["#4ade80", "#16a34a"], ["#f87171", "#dc2626"],
  ["#2dd4bf", "#0d9488"], ["#c084fc", "#9333ea"], ["#fbbf24", "#d97706"], ["#38bdf8", "#0284c7"],
];

export function Shell({
  modules,
  side,
  children,
  user,
  lang,
  theme,
  alerts,
  brandLogo,
  company,
  labels,
}: {
  modules: NavModule[];
  side: SideItem[];
  children: ReactNode;
  user: { name: string; role: string };
  lang: "ar" | "en";
  theme: "light" | "dark";
  alerts: number;
  brandLogo: string | null;
  /** The open company, and whether there are others to switch to. */
  company: { name: string; sub: string; canSwitch: boolean };
  labels: { print: string; printedOn: string; brand: string; tagline: string; company: string; switchCompany: string; designer: string; designerRole: string; rights: string; by: string; search: string; signout: string; alerts: string; menu: string; theme: string; modules: string; status: string; home: string; slogan1: string; slogan2: string; brandShort: string; chat: string; help: string; lang: string; brandTag: string };
}) {
  const path = usePathname() ?? "/";
  const [drawer, setDrawer] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const toggle = () => {
    if (window.matchMedia("(min-width: 1024px)").matches) setCollapsed((c) => !c);
    else setDrawer((d) => !d);
  };

  // most specific matching menu item decides the active workspace (for the tab strip)
  const { activeHref, activeKey } = useMemo(() => {
    let best: { href: string; key: string } | null = null;
    for (const m of modules)
      for (const s of m.sections)
        for (const i of s.items)
          if (matches(path, i.href) && (!best || i.href.split("?")[0].length > best.href.split("?")[0].length)) best = { href: i.href, key: m.key };
    return { activeHref: best?.href, activeKey: best?.key ?? modules[0]?.key };
  }, [modules, path]);
  const current = modules.find((m) => m.key === activeKey) ?? modules[0];
  const onHome = path === "/";
  const inModule = !onHome && current && current.key !== "home";
  const items = inModule ? current.sections.flatMap((s) => s.items) : [];

  // the side entry with the longest matching path is the active one
  const activeSide = useMemo(() => {
    let best: { i: number; len: number } | null = null;
    side.forEach((x, i) => {
      for (const m of [x.href, ...x.match]) {
        const h = m.split("?")[0];
        if (matches(path, h) && (!best || h.length > best.len)) best = { i, len: h.length };
      }
    });
    return (best as { i: number; len: number } | null)?.i ?? -1;
  }, [side, path]);

  const brandMark = brandLogo ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={brandLogo} alt={labels.brand} className="h-10 w-10 rounded-xl bg-white object-contain p-1" />
  ) : (
    <Logo className="h-10 w-10 drop-shadow-lg" />
  );

  const burger = (
    <button type="button" onClick={toggle} className="grid h-10 w-10 shrink-0 place-items-center rounded-lg text-white hover:bg-white/10" aria-label={labels.menu} title={labels.menu}>
      <Icon name="menu" className="h-6 w-6" />
    </button>
  );
  const sideShown = collapsed ? "lg:-start-[250px]" : "lg:start-0";

  return (
    <div className={`sky-page sky-layer relative min-h-screen print:ps-0 ${collapsed ? "" : "lg:ps-[256px]"}`}>
      {drawer && <button type="button" aria-label={labels.menu} onClick={() => setDrawer(false)} className="fixed inset-0 z-30 bg-[#0a1f45]/40 lg:hidden" />}
      {/* Side menu: drawer on phones, fixed on large screens */}
      <aside
        className={`side-nav fixed inset-y-0 z-40 flex w-[232px] flex-col text-white transition-[inset-inline-start] duration-200 print:hidden ${drawer ? "max-lg:start-0" : "max-lg:-start-[250px]"} ${sideShown}`}
      >
        <div className="relative z-10 flex h-[76px] shrink-0 items-center gap-2 bg-[#081b3f] ps-3">
          {burger}
          <Link href="/" className="flex items-center" title={labels.brand} onClick={() => setDrawer(false)}>
            <BrandLockup name={company.name} sub={company.sub} logo={brandLogo} size="sm" />
          </Link>
        </div>
        {company.canSwitch && (
          <a href="/select-company" className="relative z-10 mx-3 mt-3 flex items-center justify-center gap-2 rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-[13px] font-bold text-white transition hover:bg-white/20">
            <Icon name="companies" className="h-4 w-4" /> {labels.switchCompany}
          </a>
        )}
        <nav className="thin-scroll flex-1 overflow-y-auto py-4">
          {side.map((x, i) => {
            const on = i === activeSide;
            return (
              <Link
                key={x.href}
                href={x.href}
                onClick={() => setDrawer(false)}
                className={`side-item flex items-center gap-3 text-[14.5px] transition ${on ? "is-on font-bold text-white" : "text-blue-50/90 hover:bg-white/10 hover:text-white"}`}
              >
                <Icon3D name={x.icon} c1={TILE[i % TILE.length][0]} c2={TILE[i % TILE.length][1]} size={30} />
                <span className="flex-1 truncate">{x.label}</span>
                {x.badge ? (
                  <span className="grid h-[22px] min-w-[22px] place-items-center rounded-full bg-[#ef3b4f] px-1.5 text-[11.5px] font-bold text-white">{x.badge > 99 ? "99+" : x.badge}</span>
                ) : x.chevron ? (
                  <Icon name={lang === "ar" ? "left" : "right"} className="h-4 w-4 opacity-70" />
                ) : null}
              </Link>
            );
          })}
        </nav>
        <div className="relative shrink-0 overflow-hidden px-5 pb-6 pt-10">
          <svg aria-hidden viewBox="0 0 240 170" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 h-full w-full">
            <path d="M0 40 C60 10 150 80 240 30 V170 H0 Z" fill="#1666d8" opacity="0.28" />
            <path d="M0 95 C70 50 160 140 240 70 V170 H0 Z" fill="#1a73e8" opacity="0.35" />
            <path d="M0 130 C80 90 150 170 240 120 V170 H0 Z" fill="#2f8bff" opacity="0.35" />
            <path d="M0 52 C60 22 150 92 240 42" stroke="#6fb0ff" strokeWidth="1.3" fill="none" opacity="0.7" />
            <path d="M0 108 C70 64 160 152 240 84" stroke="#9ccaff" strokeWidth="1" fill="none" opacity="0.6" />
          </svg>
          <div className="relative">
            <BrandLockup name={company.name} sub={company.sub} logo={brandLogo} size="sm" />
            <div className="mt-3 text-[15px] font-extrabold uppercase leading-snug tracking-wide">{labels.slogan1} {labels.slogan2}</div>
            <div className="mt-1 text-[11px] text-blue-100/75">{labels.by} {labels.designer}</div>
          </div>
        </div>
      </aside>
      <header className="relative z-20 print:hidden">
        <div className="flex h-[64px] items-center gap-2 pe-3 md:pe-6 lg:h-[76px] xl:pe-8">
          {/* brand plate when the side menu is not showing (phones, or collapsed) */}
          <div className={`brand-tab relative h-full shrink-0 items-center gap-1.5 ps-2 pe-10 ${collapsed ? "flex" : "flex lg:hidden"}`}>
            {burger}
            <Link href="/" title={labels.brand} className="flex items-center">
              <BrandLockup name={company.name} sub={company.sub} logo={brandLogo} size="sm" className="[&>span:last-child]:hidden sm:[&>span:last-child]:inline" />
            </Link>
          </div>
          {/* the curved end of the side menu's brand plate */}
          <div aria-hidden className="hidden" />
          <form action="/search" className="relative mx-auto hidden w-full max-w-[640px] flex-1 md:block">
            <span className="pointer-events-none absolute inset-y-0 start-4 grid place-items-center text-[var(--navy2)]">
              <Icon name="search" className="h-5 w-5" strokeWidth={2.2} />
            </span>
            <input
              name="q"
              placeholder={labels.search}
              className="h-12 w-full rounded-full search-pill border border-white/70 bg-white/90 ps-12 pe-12 text-[15px] text-slate-800 shadow-[0_4px_16px_-6px_rgb(15_53_118/0.25)] outline-none transition placeholder:text-slate-600 focus:bg-white focus:ring-4 focus:ring-[#1a73e8]/15"
            />
            <span className="pointer-events-none absolute inset-y-0 end-4 grid place-items-center text-[var(--navy2)]">
              <Icon name="search" className="h-[18px] w-[18px]" strokeWidth={2.2} />
            </span>
          </form>
          <div className="ms-auto flex items-center gap-1 md:ms-4 md:gap-2">
            <Link href="/search" className="grid h-10 w-10 place-items-center rounded-full text-[var(--navy2)] hover:bg-white/50 md:hidden" aria-label={labels.search}>
              <Icon name="search" className="h-[22px] w-[22px]" />
            </Link>
            <NotificationBell initial={alerts} label={labels.alerts} lang={lang} />
            <Link href="/finance/requests" className="hidden h-11 w-11 place-items-center rounded-full text-[var(--navy2)] hover:bg-white/50 sm:grid" aria-label={labels.chat} title={labels.chat}>
              <Icon name="chat" className="h-[25px] w-[25px]" />
            </Link>
            <Link href="/settings" className="hidden h-11 w-11 place-items-center rounded-full text-[var(--navy2)] hover:bg-white/50 sm:grid" aria-label={labels.help} title={labels.help}>
              <Icon name="helpc" className="h-[25px] w-[25px]" />
            </Link>
            <details className="relative ms-1">
              <summary className="flex cursor-pointer list-none items-center gap-2.5 rounded-full py-1 ps-1 pe-2 hover:bg-white/40 [&::-webkit-details-marker]:hidden">
                <Avatar name={user.name} size={44} className="!bg-none !bg-[#0a2350] !font-bold !ring-2 !ring-white/70" />
                <span className="hidden leading-tight xl:block">
                  <span className="block text-[15px] font-extrabold text-[var(--navy2)]">{user.name}</span>
                  <span className="flex items-center gap-1 text-[12.5px] font-medium text-[var(--navy2)]/80">
                    {user.role} <Icon name="down" className="h-3.5 w-3.5" />
                  </span>
                </span>
              </summary>
              <div className="absolute end-0 top-full z-50 mt-2 w-56 overflow-hidden rounded-2xl border border-[#e1e8f3] bg-white p-1.5 text-sm text-slate-700 shadow-xl">
                <div className="px-3 py-2 xl:hidden">
                  <div className="font-bold text-slate-900">{user.name}</div>
                  <div className="text-xs text-slate-500">{user.role}</div>
                </div>
                {company.canSwitch && (
                  <a href="/select-company" className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 hover:bg-slate-50">
                    <Icon name="companies" className="h-4 w-4 text-[#1a73e8]" /> {labels.switchCompany}
                  </a>
                )}
                <a href={`/lang?to=${lang === "en" ? "ar" : "en"}&back=${encodeURIComponent(path)}`} className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 hover:bg-slate-50">
                  <Icon name="lang" className="h-4 w-4 text-[#1a73e8]" /> {labels.lang}
                </a>
                <a href={`/theme?to=${theme === "dark" ? "light" : "dark"}&back=${encodeURIComponent(path)}`} className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 hover:bg-slate-50">
                  <Icon name={theme === "dark" ? "sun" : "moon"} className="h-4 w-4 text-[#1a73e8]" /> {labels.theme}
                </a>
                <button type="button" onClick={() => window.print()} className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 hover:bg-slate-50">
                  <Icon name="print" className="h-4 w-4 text-[#1a73e8]" /> {labels.print}
                </button>
                <form action="/auth/signout" method="post">
                  <button className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-rose-600 hover:bg-rose-50">
                    <Icon name="logout" className="h-4 w-4" /> {labels.signout}
                  </button>
                </form>
              </div>
            </details>
          </div>
        </div>
        {inModule && items.length > 1 && (
          <nav className="tab-strip mx-3 rounded-[20px] border border-white/80 bg-white/70 shadow-[0_18px_40px_-26px_rgb(30_41_120/0.45)] backdrop-blur-xl md:mx-6">
            <div className="thin-scroll flex gap-1 overflow-x-auto px-2 py-2">
              {items.map((i) => {
                const active = i.href === activeHref;
                return (
                  <Link
                    key={i.href}
                    href={i.href}
                    className={`inline-flex shrink-0 items-center gap-2 rounded-xl px-3 py-2 text-[13.5px] transition ${active ? "bg-gradient-to-br from-[#3b82f6] to-[#4f46e5] font-semibold text-white shadow-[0_8px_18px_-8px_rgb(79_70_229/0.8)]" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"}`}
                  >
                    <Icon name={i.icon} className="h-4 w-4" />
                    {i.label}
                  </Link>
                );
              })}
            </div>
          </nav>
        )}
      </header>
      {/* Printed pages: brand on top, designer credit and copyright at the bottom of every page.
          In print the wrapper acts as a table so the footer space repeats on each page. */}
      <div className="pw">
        <div className="pw-h">
          <div className="print-header hidden items-center justify-between border-b-2 border-[#3730a3] pb-2 mb-4 print:flex">
            <div className="flex items-center gap-2.5">
              {brandMark}
              <div className="leading-tight">
                <div className="text-[15px] font-extrabold text-black">{labels.brand}</div>
                <div className="text-[11px] text-slate-600">{labels.company}</div>
              </div>
            </div>
            <div className="text-[11px] text-slate-600">{labels.printedOn}: {new Date().toLocaleDateString()}</div>
          </div>
        </div>
        <div className="pw-b">
          <main className="relative z-10 mx-auto max-w-[1680px] px-3 pb-6 pt-2 md:px-6 print:max-w-none print:p-0">{children}</main>
        </div>
        <div className="pw-f"><div className="hidden h-16 print:block" /></div>
      </div>
      <div className="print-footer hidden items-center justify-between border-t border-slate-300 pt-1.5 print:flex">
        <span className="text-[10px] text-slate-600">© {new Date().getFullYear()} {labels.brand} · {labels.rights}</span>
        <span className="flex items-center gap-1.5">
          <span className="text-[10px] text-slate-500">{labels.by}</span>
          <DesignerCredit name={labels.designer} role={labels.designerRole} />
        </span>
      </div>
      <footer className="relative z-10 mt-4 border-t border-[#e1e8f3] bg-white print:hidden">
        <div className="border-b border-[#eef2f8] foot-bar bg-[#f7faff]">
          <div className="mx-auto flex max-w-[1400px] items-center justify-between gap-3 px-4 py-2 text-[12px] text-slate-600 md:px-8">
            <span className="inline-flex items-center gap-1.5">
              <span className="grid h-4 w-4 place-items-center rounded-full bg-emerald-500 text-[9px] font-bold text-white">✓</span>
              {labels.status}
            </span>
            <span className="num" suppressHydrationWarning>{new Date().toLocaleDateString(lang === "en" ? "en-GB" : "ar-KW-u-nu-latn", { day: "numeric", month: "short", year: "numeric" })}</span>
          </div>
        </div>
        <div className="mx-auto flex max-w-[1400px] flex-col items-center justify-between gap-3 px-4 py-5 text-[12px] text-slate-500 md:flex-row md:px-8">
          <div className="text-center md:text-start">
            <span className="font-semibold text-slate-700">© {new Date().getFullYear()} {labels.brand}</span> · {labels.rights}
          </div>
          <div className="flex items-center gap-2">
            <span className="text-slate-400">{labels.by}</span>
            <DesignerCredit name={labels.designer} role={labels.designerRole} />
          </div>
        </div>
      </footer>
    </div>
  );
}
