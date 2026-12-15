"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { Icon } from "./Icon";
import { Logo } from "./Logo";
import { Avatar } from "./Avatar";

export type NavItem = { href: string; label: string; icon: string };
export type NavSection = { title: string; items: NavItem[] };

function isActive(path: string, href: string) {
  if (href === "/") return path === "/";
  return path === href || path.startsWith(href + "/");
}

export function Shell({
  sections,
  children,
  user,
  lang,
  theme,
  alerts,
  labels,
}: {
  sections: NavSection[];
  children: ReactNode;
  user: { name: string; role: string };
  lang: "ar" | "en";
  theme: "light" | "dark";
  alerts: number;
  labels: { brand: string; tagline: string; search: string; signout: string; alerts: string; menu: string; theme: string };
}) {
  const path = usePathname() ?? "/";
  const [open, setOpen] = useState(false);
  // highlight only the most specific matching item (so /finance is not lit on /finance/vouchers)
  const activeHref = sections
    .flatMap((s) => s.items.map((i) => i.href))
    .filter((h) => isActive(path, h.split("?")[0]))
    .sort((a, b) => b.length - a.length)[0];

  const nav = (
    <nav className="thin-scroll flex-1 space-y-6 overflow-y-auto px-3 py-5">
      {sections.map((s) => (
        <div key={s.title}>
          <div className="mb-2 px-3 text-[11px] font-semibold text-teal-200/60">{s.title}</div>
          <ul className="space-y-0.5">
            {s.items.map((i) => {
              const active = i.href === activeHref;
              return (
                <li key={i.href}>
                  <Link
                    href={i.href}
                    onClick={() => setOpen(false)}
                    className={`group flex items-center gap-3 rounded-xl px-3 py-2 text-[14px] transition-colors duration-150 ${
                      active ? "bg-white/10 font-semibold text-white" : "text-teal-50/75 hover:bg-white/5 hover:text-white"
                    }`}
                  >
                    <span
                      className={`grid h-8 w-8 place-items-center rounded-lg transition-colors ${
                        active ? "bg-brand text-white" : "bg-white/5 text-teal-100/70 group-hover:text-white"
                      }`}
                    >
                      <Icon name={i.icon} className="h-[18px] w-[18px]" />
                    </span>
                    {i.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );

  const brand = (
    <div className="flex items-center gap-3 px-5 py-5">
      <Logo className="h-10 w-10 shrink-0 drop-shadow-lg" />
      <div className="leading-tight">
        <div className="text-[17px] font-bold text-white">{labels.brand}</div>
        <div className="text-[11.5px] text-teal-100/60">{labels.tagline}</div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-canvas">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 start-0 z-30 hidden w-[264px] flex-col bg-ink lg:flex print:!hidden">
        {brand}
        {nav}
      </aside>

      {/* Mobile drawer */}
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button aria-label="close" className="absolute inset-0 bg-ink/50 backdrop-blur-sm" onClick={() => setOpen(false)} />
          <aside className="rise absolute inset-y-0 start-0 flex w-[280px] flex-col bg-ink shadow-2xl">
            <div className="flex items-center justify-between pe-3">
              {brand}
              <button onClick={() => setOpen(false)} className="rounded-lg p-2 text-teal-100" aria-label="close">
                <Icon name="close" />
              </button>
            </div>
            {nav}
          </aside>
        </div>
      )}

      <div className="lg:ps-[264px] print:!ps-0">
        {/* Top bar */}
        <header className="sticky top-0 z-20 border-b border-slate-200/70 bg-white/80 backdrop-blur-md print:hidden">
          <div className="flex h-16 items-center gap-3 px-4 md:px-8">
            <button onClick={() => setOpen(true)} className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden" aria-label={labels.menu}>
              <Icon name="menu" />
            </button>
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
                <Avatar name={user.name} size={36} />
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
