"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useMemo, type ReactNode } from "react";
import type { NavModule } from "@/lib/nav";
import { Icon } from "./Icon";
import { Logo } from "./Logo";
import { Avatar } from "./Avatar";
import { DesignerCredit } from "./DesignerMark";

export type { NavItem, NavSection, NavModule } from "@/lib/nav";

function matches(path: string, href: string) {
  const h = href.split("?")[0];
  if (h === "/") return path === "/";
  return path === h || path.startsWith(h + "/");
}

/**
 * App frame: a top bar (no side menu). The home page is an app launcher; inside a
 * section, its pages appear as a strip of tabs under the bar.
 */
export function Shell({
  modules,
  children,
  user,
  lang,
  theme,
  alerts,
  brandLogo,
  labels,
}: {
  modules: NavModule[];
  children: ReactNode;
  user: { name: string; role: string };
  lang: "ar" | "en";
  theme: "light" | "dark";
  alerts: number;
  brandLogo: string | null;
  labels: { print: string; printedOn: string; brand: string; tagline: string; company: string; designer: string; designerRole: string; rights: string; by: string; search: string; signout: string; alerts: string; menu: string; theme: string; modules: string; status: string; home: string; slogan1: string; slogan2: string };
}) {
  const path = usePathname() ?? "/";

  // most specific matching menu item decides the active item and the active workspace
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

  const homeItems = modules.find((m) => m.key === "home")?.sections.flatMap((x) => x.items) ?? [];
  const side = [
    { href: "/", label: labels.home, icon: "dashboard", active: onHome, chevron: false, badge: 0 },
    ...modules
      .filter((m) => m.key !== "home")
      .map((m) => ({ href: m.sections[0]?.items[0]?.href ?? "/", label: m.label, icon: m.icon, active: !onHome && current?.key === m.key, chevron: true, badge: 0 })),
    ...homeItems
      .filter((i) => i.href !== "/")
      .map((i) => ({ href: i.href, label: i.label, icon: i.icon, active: !onHome && matches(path, i.href), chevron: false, badge: i.href === "/notifications" ? alerts : 0 })),
  ];

  const brandMark = brandLogo ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={brandLogo} alt={labels.brand} className="h-10 w-10 rounded-xl bg-white object-contain p-1" />
  ) : (
    <Logo className="h-10 w-10 drop-shadow-lg" />
  );

  return (
    <div className="min-h-screen bg-canvas lg:ps-60 print:ps-0">
      {/* Side menu on large screens, in the same navy as the top bar */}
      <aside className="fixed inset-y-0 start-0 z-30 hidden w-60 flex-col text-white lg:flex print:hidden" style={{ background: "linear-gradient(180deg, #081c40 0%, #0b2a5e 55%, #0e3a80 100%)" }}>
        <Link href="/" className="flex h-16 items-center gap-2.5 border-b border-white/10 px-5">
          {brandMark}
          <span className="leading-tight">
            <span className="block text-[16px] font-extrabold">{labels.brand}</span>
            <span className="block text-[11px] text-blue-200/70">{labels.tagline}</span>
          </span>
        </Link>
        <nav className="thin-scroll flex-1 space-y-1 overflow-y-auto px-3 py-4">
          {side.map((x) => {
            const on = x.active;
            return (
              <Link
                key={x.href}
                href={x.href}
                className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-[14px] transition ${on ? "bg-[#1a73e8] font-semibold text-white shadow-lg shadow-blue-900/40" : "text-blue-100/85 hover:bg-white/10 hover:text-white"}`}
              >
                <Icon name={x.icon} className="h-[19px] w-[19px] shrink-0" />
                <span className="flex-1 truncate">{x.label}</span>
                {x.badge ? (
                  <span className="grid h-5 min-w-5 place-items-center rounded-full bg-coral px-1.5 text-[10.5px] font-bold text-white">{x.badge > 99 ? "99+" : x.badge}</span>
                ) : x.chevron ? (
                  <Icon name={lang === "ar" ? "left" : "right"} className="h-4 w-4 opacity-50" />
                ) : null}
              </Link>
            );
          })}
        </nav>
        <div className="relative overflow-hidden border-t border-white/10 px-5 py-5">
          <svg aria-hidden viewBox="0 0 240 90" className="pointer-events-none absolute inset-x-0 bottom-0 h-24 w-full opacity-40">
            <path d="M0 70 C60 30 120 90 240 40 V90 H0 Z" fill="#1a73e8" />
            <path d="M0 80 C80 50 150 100 240 60" stroke="#7fb4ff" strokeWidth="1.5" fill="none" />
          </svg>
          <div className="relative text-[15px] font-extrabold leading-snug">{labels.slogan1}<br />{labels.slogan2}</div>
          <div className="relative mt-1 text-[11px] text-blue-200/70">{labels.company}</div>
        </div>
      </aside>
      <header className="sticky top-0 z-20 print:hidden">
        <div className="topbar relative text-white" style={{ background: "linear-gradient(90deg, #0a2350 0%, #0f3576 60%, #1450a8 100%)" }}>
          <div className="mx-auto flex h-16 max-w-[1400px] items-center gap-2 px-3 md:gap-3 md:px-8">
            <Link href="/" className="flex shrink-0 items-center gap-2.5 lg:hidden" title={labels.brand}>
              {brandMark}
              <span className="hidden leading-tight sm:block">
                <span className="block text-[15px] font-bold">{labels.brand}</span>
                <span className="block text-[11px] text-indigo-200/70">{labels.tagline}</span>
              </span>
            </Link>
            <Link
              href="/"
              className={`ms-1 inline-flex h-10 shrink-0 items-center gap-2 rounded-xl px-3 text-sm font-semibold transition ${onHome ? "bg-gold text-[#0d1033]" : "bg-white/10 text-white hover:bg-white/20"}`}
            >
              <Icon name="dashboard" className="h-[18px] w-[18px]" />
              <span className="hidden sm:inline">{labels.modules}</span>
            </Link>
            {inModule && (
              <span className="hidden min-w-0 items-center gap-2 truncate rounded-xl px-3 py-2 text-sm font-semibold text-white md:inline-flex" style={{ background: current.color }}>
                <Icon name={current.icon} className="h-4 w-4 shrink-0" /> <span className="truncate">{current.label}</span>
              </span>
            )}
            <form action="/search" className="relative ms-2 hidden max-w-sm flex-1 lg:block">
              <span className="pointer-events-none absolute inset-y-0 start-3 grid place-items-center text-indigo-200/70">
                <Icon name="search" className="h-4 w-4" />
              </span>
              <input
                name="q"
                placeholder={labels.search}
                className="h-10 w-full rounded-xl border border-white/10 bg-white/10 ps-9 pe-3 text-sm text-white outline-none transition placeholder:text-indigo-200/60 focus:bg-white/15 focus:ring-4 focus:ring-white/10"
              />
            </form>
            <div className="ms-auto flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => window.print()}
                className="grid h-10 w-10 place-items-center rounded-xl text-indigo-100 hover:bg-white/10"
                aria-label={labels.print}
                title={labels.print}
              >
                <Icon name="print" className="h-[19px] w-[19px]" />
              </button>
              <a
                href={`/lang?to=${lang === "en" ? "ar" : "en"}&back=${encodeURIComponent(path)}`}
                className="flex h-10 items-center gap-1.5 rounded-xl px-3 text-sm font-medium text-indigo-100 hover:bg-white/10"
              >
                <Icon name="lang" className="h-4 w-4" />
                <span className="hidden sm:inline">{lang === "en" ? "العربية" : "English"}</span>
              </a>
              <a
                href={`/theme?to=${theme === "dark" ? "light" : "dark"}&back=${encodeURIComponent(path)}`}
                className="grid h-10 w-10 place-items-center rounded-xl text-indigo-100 hover:bg-white/10"
                aria-label={labels.theme}
                title={labels.theme}
              >
                <Icon name={theme === "dark" ? "sun" : "moon"} className="h-[19px] w-[19px]" />
              </a>
              <Link href="/notifications" className="relative grid h-10 w-10 place-items-center rounded-xl text-indigo-100 hover:bg-white/10" aria-label={labels.alerts}>
                <Icon name="bell" className="h-[19px] w-[19px]" />
                {alerts > 0 && (
                  <span className="absolute end-1.5 top-1.5 grid h-4 min-w-4 place-items-center rounded-full bg-coral px-1 text-[10px] font-bold text-white">
                    {alerts > 99 ? "99+" : alerts}
                  </span>
                )}
              </Link>
              <div className="ms-1 flex items-center gap-2.5 border-s border-white/15 ps-3">
                <Avatar name={user.name} size={36} className="!ring-white/20" />
                <div className="hidden leading-tight xl:block">
                  <div className="text-sm font-semibold text-white">{user.name}</div>
                  <div className="text-[11.5px] text-indigo-200/70">{user.role}</div>
                </div>
                <form action="/auth/signout" method="post">
                  <button className="grid h-9 w-9 place-items-center rounded-lg text-indigo-200/70 hover:bg-white/10 hover:text-white" aria-label={labels.signout} title={labels.signout}>
                    <Icon name="logout" className="h-4 w-4" />
                  </button>
                </form>
              </div>
            </div>
          </div>
        </div>
        {inModule && items.length > 1 && (
          <nav className="border-b border-[#e3e6ee] bg-white">
            <div className="thin-scroll mx-auto flex max-w-[1400px] gap-1 overflow-x-auto px-3 py-2 md:px-8">
              {items.map((i) => {
                const active = i.href === activeHref;
                return (
                  <Link
                    key={i.href}
                    href={i.href}
                    className={`inline-flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-[13.5px] transition ${active ? "font-semibold text-white" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"}`}
                    style={active ? { background: current.color } : undefined}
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
          <main className="mx-auto max-w-[1400px] px-4 py-6 md:px-8 md:py-8 print:max-w-none print:p-0">{children}</main>
        </div>
        <div className="pw-f"><div className="hidden h-16 print:block" /></div>
      </div>
      <div className="print-footer hidden items-center justify-between border-t border-slate-300 pt-1.5 print:flex">
        <span className="text-[10px] text-slate-600">© {new Date().getFullYear()} {labels.brand} · {labels.company} · {labels.rights}</span>
        <span className="flex items-center gap-1.5">
          <span className="text-[10px] text-slate-500">{labels.by}</span>
          <DesignerCredit name={labels.designer} role={labels.designerRole} />
        </span>
      </div>
      <footer className="mt-4 border-t border-[#e1e8f3] bg-white print:hidden">
        <div className="border-b border-[#eef2f8] bg-[#f7faff]">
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
            <span className="font-semibold text-slate-700">© {new Date().getFullYear()} {labels.brand}</span> · {labels.company} · {labels.rights}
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
