"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useMemo, useState, type ReactNode } from "react";
import type { NavModule } from "@/lib/nav";
import { Icon } from "./Icon";
import { Logo } from "./Logo";
import { Avatar } from "./Avatar";

export type { NavItem, NavSection, NavModule } from "@/lib/nav";

function matches(path: string, href: string) {
  const h = href.split("?")[0];
  if (h === "/") return path === "/";
  return path === h || path.startsWith(h + "/");
}

/**
 * App frame: a dark rail of workspaces (Finance, HR, Fleet…) and, beside it,
 * the menu of the current workspace only.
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
  labels: { brand: string; tagline: string; search: string; signout: string; alerts: string; menu: string; theme: string; modules: string };
}) {
  const path = usePathname() ?? "/";
  const [open, setOpen] = useState(false);

  // most specific matching menu item decides the active item and the active workspace
  const { activeHref, activeKey } = useMemo(() => {
    let best: { href: string; key: string } | null = null;
    for (const m of modules)
      for (const s of m.sections)
        for (const i of s.items)
          if (matches(path, i.href) && (!best || i.href.split("?")[0].length > best.href.split("?")[0].length)) best = { href: i.href, key: m.key };
    return { activeHref: best?.href, activeKey: best?.key ?? modules[0]?.key };
  }, [modules, path]);
  const [picked, setPicked] = useState<string | null>(null);
  const current = modules.find((m) => m.key === (open && picked ? picked : activeKey)) ?? modules[0];
  const firstHref = (m: NavModule) => m.sections[0]?.items[0]?.href ?? "/";

  const brandMark = brandLogo ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={brandLogo} alt={labels.brand} className="h-10 w-10 rounded-xl bg-white object-contain p-1" />
  ) : (
    <Logo className="h-10 w-10 drop-shadow-lg" />
  );

  const menu = (m: NavModule) => (
    <nav className="thin-scroll flex-1 space-y-6 overflow-y-auto px-3 pb-6">
      {m.sections.map((s) => (
        <div key={s.title}>
          {m.sections.length > 1 && <div className="mb-1.5 px-3 text-[11px] font-semibold uppercase tracking-wide text-slate-400">{s.title}</div>}
          <ul className="space-y-0.5">
            {s.items.map((i) => {
              const active = i.href === activeHref;
              return (
                <li key={i.href}>
                  <Link
                    href={i.href}
                    onClick={() => setOpen(false)}
                    className={`group relative flex items-center gap-3 rounded-xl px-3 py-2 text-[14px] transition-colors ${
                      active ? "bg-slate-100 font-semibold text-slate-900" : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                    }`}
                  >
                    {active && <span className="absolute inset-y-2 start-0 w-1 rounded-full" style={{ background: m.color }} />}
                    <Icon name={i.icon} className={`h-[18px] w-[18px] ${active ? "" : "text-slate-400 group-hover:text-slate-600"}`} />
                    <span style={active ? { color: m.color } : undefined} className={active ? "brightness-90" : ""}>{i.label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );

  const panelHead = (m: NavModule) => (
    <div className="flex items-center gap-3 px-5 pb-4 pt-6">
      <span className="grid h-10 w-10 place-items-center rounded-xl text-white shadow-md" style={{ background: m.color }}>
        <Icon name={m.icon} className="h-5 w-5" />
      </span>
      <div className="min-w-0 leading-tight">
        <div className="truncate text-[16px] font-bold text-slate-900">{m.label}</div>
        <div className="truncate text-[11.5px] text-slate-500">{m.desc}</div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-canvas">
      {/* Desktop: workspace rail */}
      <aside className="fixed inset-y-0 start-0 z-30 hidden w-[84px] flex-col items-center bg-ink py-4 lg:flex print:!hidden">
        <Link href="/" className="mb-5" title={labels.brand}>{brandMark}</Link>
        <nav className="thin-scroll flex w-full flex-1 flex-col items-center gap-1.5 overflow-y-auto px-2">
          {modules.map((m) => {
            const on = m.key === activeKey;
            return (
              <Link
                key={m.key}
                href={firstHref(m)}
                title={m.label}
                className={`group flex w-full flex-col items-center gap-1 rounded-2xl px-1 py-2.5 text-center transition ${on ? "bg-white/10" : "hover:bg-white/5"}`}
              >
                <span
                  className={`grid h-10 w-10 place-items-center rounded-xl transition ${on ? "text-white shadow-lg" : "bg-white/5 text-teal-100/70 group-hover:text-white"}`}
                  style={on ? { background: m.color } : undefined}
                >
                  <Icon name={m.icon} className="h-5 w-5" />
                </span>
                <span className={`text-[10.5px] leading-tight ${on ? "font-semibold text-white" : "text-teal-100/60 group-hover:text-teal-50"}`}>{m.label}</span>
              </Link>
            );
          })}
        </nav>
        <div className="mt-3"><Avatar name={user.name} size={38} className="!ring-white/20" /></div>
      </aside>

      {/* Desktop: menu of the current workspace */}
      <aside className="fixed inset-y-0 start-[84px] z-20 hidden w-[248px] flex-col border-e border-slate-200/80 bg-white lg:flex print:!hidden">
        {current && panelHead(current)}
        {current && menu(current)}
        <div className="border-t border-slate-100 px-5 py-3 text-[11px] text-slate-400">
          {labels.brand} · {labels.tagline}
        </div>
      </aside>

      {/* Mobile drawer: workspaces on top, then the chosen workspace's menu */}
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button aria-label="close" className="absolute inset-0 bg-ink/50 backdrop-blur-sm" onClick={() => setOpen(false)} />
          <aside className="rise absolute inset-y-0 start-0 flex w-[310px] max-w-[88vw] flex-col bg-white shadow-2xl">
            <div className="flex items-center gap-3 bg-ink px-4 py-4">
              {brandMark}
              <div className="min-w-0 flex-1 leading-tight">
                <div className="font-bold text-white">{labels.brand}</div>
                <div className="truncate text-[11px] text-teal-100/60">{labels.tagline}</div>
              </div>
              <button onClick={() => setOpen(false)} className="rounded-lg p-2 text-teal-100" aria-label="close">
                <Icon name="close" />
              </button>
            </div>
            <div className="grid grid-cols-3 gap-2 border-b border-slate-100 p-3">
              {modules.map((m) => {
                const on = m.key === current?.key;
                return (
                  <button
                    key={m.key}
                    onClick={() => setPicked(m.key)}
                    className={`flex flex-col items-center gap-1 rounded-xl px-1 py-2 text-[11px] ${on ? "bg-slate-100 font-semibold text-slate-900" : "text-slate-500"}`}
                  >
                    <span className="grid h-9 w-9 place-items-center rounded-xl text-white" style={{ background: m.color, opacity: on ? 1 : 0.85 }}>
                      <Icon name={m.icon} className="h-[18px] w-[18px]" />
                    </span>
                    {m.label}
                  </button>
                );
              })}
            </div>
            {current && panelHead(current)}
            {current && menu(current)}
          </aside>
        </div>
      )}

      <div className="lg:ps-[332px] print:!ps-0">
        <header className="sticky top-0 z-10 border-b border-slate-200/70 bg-white/80 backdrop-blur-md print:hidden">
          <div className="flex h-16 items-center gap-3 px-4 md:px-8">
            <button onClick={() => { setPicked(null); setOpen(true); }} className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden" aria-label={labels.menu}>
              <Icon name="menu" />
            </button>
            {current && (
              <span className="hidden items-center gap-2 rounded-full px-3 py-1 text-xs font-semibold text-white sm:inline-flex lg:hidden" style={{ background: current.color }}>
                <Icon name={current.icon} className="h-3.5 w-3.5" /> {current.label}
              </span>
            )}
            <form action="/search" className="relative hidden max-w-md flex-1 md:block">
              <span className="pointer-events-none absolute inset-y-0 start-3 grid place-items-center text-slate-400">
                <Icon name="search" className="h-4 w-4" />
              </span>
              <input
                name="q"
                placeholder={labels.search}
                className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 ps-9 pe-3 text-sm outline-none transition focus:border-brand focus:bg-white focus:ring-4 focus:ring-brand/10"
              />
            </form>
            <div className="ms-auto flex items-center gap-1.5">
              <a
                href={`/lang?to=${lang === "en" ? "ar" : "en"}&back=${encodeURIComponent(path)}`}
                className="flex h-10 items-center gap-1.5 rounded-xl px-3 text-sm font-medium text-slate-600 hover:bg-slate-100"
              >
                <Icon name="lang" className="h-4 w-4" />
                {lang === "en" ? "العربية" : "English"}
              </a>
              <a
                href={`/theme?to=${theme === "dark" ? "light" : "dark"}&back=${encodeURIComponent(path)}`}
                className="grid h-10 w-10 place-items-center rounded-xl text-slate-600 hover:bg-slate-100"
                aria-label={labels.theme}
                title={labels.theme}
              >
                <Icon name={theme === "dark" ? "sun" : "moon"} className="h-[19px] w-[19px]" />
              </a>
              <Link href="/notifications" className="relative grid h-10 w-10 place-items-center rounded-xl text-slate-600 hover:bg-slate-100" aria-label={labels.alerts}>
                <Icon name="bell" className="h-[19px] w-[19px]" />
                {alerts > 0 && (
                  <span className="absolute end-1.5 top-1.5 grid h-4 min-w-4 place-items-center rounded-full bg-coral px-1 text-[10px] font-bold text-white">
                    {alerts > 99 ? "99+" : alerts}
                  </span>
                )}
              </Link>
              <div className="ms-1 flex items-center gap-2.5 border-s border-slate-200 ps-3">
                <span className="lg:hidden"><Avatar name={user.name} size={36} /></span>
                <div className="hidden leading-tight sm:block">
                  <div className="text-sm font-semibold text-slate-800">{user.name}</div>
                  <div className="text-[11.5px] text-slate-500">{user.role}</div>
                </div>
                <form action="/auth/signout" method="post">
                  <button className="grid h-9 w-9 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700" aria-label={labels.signout} title={labels.signout}>
                    <Icon name="logout" className="h-4 w-4" />
                  </button>
                </form>
              </div>
            </div>
          </div>
        </header>
        <main className="mx-auto max-w-[1400px] px-4 py-6 md:px-8 md:py-8 print:max-w-none print:p-0">{children}</main>
      </div>
    </div>
  );
}
