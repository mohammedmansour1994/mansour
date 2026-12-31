"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState, useSyncExternalStore, type MouseEvent, type ReactNode } from "react";
import type { NavModule } from "@/lib/nav";
import { Icon } from "./Icon";
import { Avatar } from "./Avatar";
import { DesignerCredit, GROUP_LOGO } from "./DesignerMark";
import { NotificationBell } from "./NotificationBell";

export type { NavItem, NavSection, NavModule } from "@/lib/nav";

/** One entry of the side menu. `match` lists the paths that light it up. */
export type SideItem = { href: string; label: string; icon: string; chevron?: boolean; badge?: number; match: string[] };

const WIDE = new Set(["/", "/finance", "/finance/gl", "/finance/ar", "/finance/ap", "/finance/close", "/finance/statements", "/finance/analyzer", "/finance/journal"]);

function matches(path: string, href: string) {
  const h = href.split("?")[0];
  if (h === "/") return path === "/";
  return path === h || path.startsWith(h + "/");
}

/** How well a menu entry fits the open page: the longest path wins, then the entry whose ?options are the open ones. */
function fit(path: string, params: { get(name: string): string | null }, href: string) {
  if (!matches(path, href)) return -1;
  const [h, query] = href.split("?");
  if (!query) return h.length * 10;
  const same = path === h && [...new URLSearchParams(query)].every(([k, v]) => params.get(k) === v);
  return h.length * 10 + (same ? 1 : -1);
}

const MENU_KEY = "app-menu";
const menuListeners = new Set<() => void>();
const onMenu = (f: () => void) => { menuListeners.add(f); return () => { menuListeners.delete(f); }; };
const menuPinned = () => { try { return localStorage.getItem(MENU_KEY) === "pinned"; } catch { return false; } };

/**
 * App frame: one navy bar on every page (menu, back, company, the page's name with the departments under it,
 * search, alerts, account). The side menu is folded; people who open it on a large screen keep it beside their pages.
 */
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
  company: { name: string; sub: string; color: string; canSwitch: boolean };
  labels: Record<"print" | "printedOn" | "brand" | "switchCompany" | "designer" | "designerRole" | "rights" | "by" | "search" | "signout" | "password" | "alerts" | "menu" | "theme" | "home" | "help" | "lang" | "favourites" | "followUp" | "back" | "departments" | "overview", string>;
}) {
  const path = usePathname() ?? "/";
  const params = useSearchParams();
  const [drawer, setDrawer] = useState(false);
  const kept = useSyncExternalStore(onMenu, menuPinned, () => false);
  const router = useRouter();
  const home = path === "/", dash = path === "/dashboard";
  // the wide finance screens take the whole width; the menu button still opens the menu over them
  const wide = WIDE.has(path);
  const toggle = () => {
    if (!dash && !wide && window.matchMedia("(min-width: 1024px)").matches) { try { localStorage.setItem(MENU_KEY, kept ? "" : "pinned"); } catch { /* storage may be off */ } menuListeners.forEach((f) => f()); }
    else setDrawer((d) => !d);
  };
  const pinned = !dash && !wide && kept;
  // shortcuts to the pages people open most, when their role shows them
  const favourites = useMemo(() => {
    const all = modules.flatMap((m) => m.sections.flatMap((x) => x.items));
    return ["/finance/income-statement", "/finance/vouchers", "/finance/treasury", "/finance/reconcile", "/finance/invoices", "/employees", "/operations/daily", "/payroll"].flatMap((h) => all.find((i) => i.href === h) ?? []).slice(0, 6);
  }, [modules]);
  const canAge = modules.some((m) => m.sections.some((x) => x.items.some((i) => i.href === "/finance/customers")));

  // most specific matching menu item decides the active workspace (for the tab strip)
  const { activeHref, activeKey, activeLabel } = useMemo(() => {
    let best: { href: string; key: string; label: string; score: number } | null = null;
    for (const m of modules)
      for (const s of m.sections)
        for (const i of s.items) {
          const score = fit(path, params, i.href);
          if (score >= 0 && (!best || score > best.score)) best = { href: i.href, key: m.key, label: i.label, score };
        }
    return { activeHref: best?.href, activeKey: best?.key ?? modules[0]?.key, activeLabel: best?.label };
  }, [modules, path, params]);

  // Red counts (e.g. approvals waiting) shown on the department that holds that page
  const moduleBadge = useMemo(() => {
    const out: Record<string, number> = {};
    for (const x of side) {
      if (!x.badge) continue;
      const h = x.href.split("?")[0];
      const m = modules.find((mm) => mm.sections.some((sec) => sec.items.some((it) => it.href.split("?")[0] === h)));
      if (m) out[m.key] = (out[m.key] ?? 0) + x.badge;
    }
    return out;
  }, [side, modules]);
  // The department whose options are showing: the one you are in, until you open another
  const [openKey, setOpenKey] = useState<string | null>(null);
  const shownKey = openKey ?? activeKey;

  // Letterhead logo of the open company, for printed pages. The group's mark stands in when a company has none.
  const printLogo = (size: string) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={brandLogo ?? GROUP_LOGO} alt={labels.brand} className={`${size} object-contain`} />
  );

  return (
    <div className={`app-frame relative min-h-screen ${dash ? "is-dash" : ""}`}>
      <header className="app-top sticky top-0 z-40 print:hidden">
        <div className="flex h-14 items-center gap-1 px-2 md:px-4">
          <button type="button" onClick={toggle} className="top-btn" aria-label={labels.menu} title={labels.menu} aria-expanded={pinned || drawer}>
            <Icon name="menu" className="h-6 w-6" />
          </button>
          {!home && (
            <button type="button" onClick={() => (window.history.length > 1 ? router.back() : router.push("/"))} className="top-btn max-[359px]:!hidden" aria-label={labels.back} title={labels.back}>
              <Icon name="back" className="h-5 w-5 ltr:rotate-180" />
            </button>
          )}
          <Link href="/" title={labels.home} aria-label={labels.home} className={`shrink-0 ${home ? "" : "max-md:hidden"}`} onClick={() => setDrawer(false)}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={brandLogo ?? GROUP_LOGO} alt="" className="h-9 w-9 rounded-[5px] bg-[#fff] object-contain" />
          </Link>
          {/* the page's name; its arrow opens the departments */}
          <details className="relative min-w-0" onClick={closeMenu}>
            <summary className="top-txt flex h-[46px] min-w-0 cursor-pointer list-none items-center gap-1.5 rounded-[5px] px-2" title={labels.departments}>
              <span className="min-w-0 leading-tight">
                <span className="block truncate text-[15.5px] font-semibold md:text-[17px]">{(!home && activeLabel) || labels.home}</span>
                <span className="block truncate text-[12px] text-white/85">{company.name}</span>
              </span>
              <Icon name="down" className="h-4 w-4 shrink-0" />
            </summary>
            <div className="menu start-0 max-h-[75vh] w-64 overflow-y-auto">
              {modules.map((m) => <Link key={m.key} href={`/?g=${m.key}`} aria-current={!home && m.key === activeKey}><Icon name={m.icon} className="h-[18px] w-[18px]" />{m.key === "home" ? labels.overview : m.label}</Link>)}
            </div>
          </details>
          {company.canSwitch && (
            // a full page load, so nothing of the previous company stays on screen
            <a href="/select-company" className="top-txt flex h-[42px] shrink-0 items-center gap-1.5 rounded-[5px] px-2 text-[13.5px] max-md:hidden" title={labels.switchCompany} aria-label={labels.switchCompany}>
              <Icon name="companies" className="h-[18px] w-[18px] lg:hidden" />
              <span className="hidden lg:inline">{labels.switchCompany}</span>
              <Icon name="down" className="hidden h-4 w-4 lg:block" />
            </a>
          )}
          <span className="flex-1" />
          <form action="/search" className="relative mx-1 hidden md:block">
            <input
              name="q"
              aria-label={labels.search}
              placeholder={labels.search}
              className="h-9 w-[200px] rounded-full border border-transparent bg-[#263646] ps-4 pe-10 text-[14px] text-white outline-none placeholder:!text-[#d0dbe5] focus:border-white/50 xl:w-[240px]"
            />
            <button className="absolute inset-y-0 end-1 grid w-9 place-items-center text-white" aria-label={labels.search}>
              <Icon name="search" className="h-[18px] w-[18px]" />
            </button>
          </form>
          <Link href="/search" className="top-btn md:!hidden" aria-label={labels.search}>
            <Icon name="search" className="h-5 w-5" />
          </Link>
          {favourites.length > 0 && (
            <details className="relative max-md:hidden" onClick={closeMenu}>
              <summary className="top-btn" aria-label={labels.favourites} title={labels.favourites}><Icon name="star" className="h-5 w-5" /></summary>
              <div className="menu end-0">
                {favourites.map((i) => (
                  <Link key={i.href} href={i.href}><Icon name={i.icon} className="h-[18px] w-[18px]" />{i.label}</Link>
                ))}
              </div>
            </details>
          )}
          {canAge && (
            <Link href="/finance/reports/aging" className="top-btn max-lg:!hidden" aria-label={labels.followUp} title={labels.followUp}>
              <Icon name="flag" className="h-5 w-5" />
            </Link>
          )}
          <NotificationBell initial={alerts} label={labels.alerts} lang={lang} />
          <Link href="/settings" className="top-btn max-md:!hidden" aria-label={labels.help} title={labels.help}>
            <Icon name="helpc" className="h-5 w-5" />
          </Link>
          <details className="relative">
            <summary className="top-txt flex h-[42px] cursor-pointer list-none items-center gap-2 rounded-[5px] px-1.5" aria-label={user.name}>
              <Avatar name={user.name} size={32} className="!bg-none !bg-[#d3e5f7] !font-bold !text-[#223548] !shadow-none !ring-0" />
              <span className="hidden max-w-[170px] text-start leading-tight xl:block">
                <span className="block truncate text-[14px] font-semibold">{user.name}</span>
                <span className="block truncate text-[12px] text-white/80">{user.role}</span>
              </span>
              <Icon name="down" className="h-4 w-4 max-md:hidden" />
            </summary>
            <div className="menu end-0 w-60">
              <div className="border-b border-slate-200 px-3 py-2 xl:hidden">
                <div className="font-semibold">{user.name}</div>
                <div className="text-xs text-slate-600">{user.role}</div>
              </div>
              {company.canSwitch && <a href="/select-company"><Icon name="companies" className="h-[18px] w-[18px]" /> {labels.switchCompany}</a>}
              <a href={`/lang?to=${lang === "en" ? "ar" : "en"}&back=${encodeURIComponent(path)}`}><Icon name="lang" className="h-[18px] w-[18px]" /> {labels.lang}</a>
              <a href={`/theme?to=${theme === "dark" ? "light" : "dark"}&back=${encodeURIComponent(path)}`}><Icon name={theme === "dark" ? "sun" : "moon"} className="h-[18px] w-[18px]" /> {labels.theme}</a>
              <button type="button" onClick={() => window.print()}><Icon name="print" className="h-[18px] w-[18px]" /> {labels.print}</button>
              <a href="/auth/set-password"><Icon name="permissions" className="h-[18px] w-[18px]" /> {labels.password}</a>
              <form action="/auth/signout" method="post">
                <button className="text-rose-700"><Icon name="logout" className="h-[18px] w-[18px]" /> {labels.signout}</button>
              </form>
            </div>
          </details>
        </div>
      </header>
      {drawer && <button type="button" aria-label={labels.menu} onClick={() => setDrawer(false)} className={`fixed inset-0 top-14 z-30 bg-[#0a1520]/55 print:hidden ${dash || wide ? "" : "lg:hidden"}`} />}
      {/* Side menu: beside the page on large screens, a drawer on phones and over the dashboard */}
      <aside className={`app-side fixed bottom-0 start-0 top-14 z-30 w-[256px] flex-col print:hidden ${drawer ? "flex" : "hidden"} ${pinned ? "lg:flex" : dash || wide ? "" : "lg:hidden"}`}>
        <nav className="thin-scroll flex-1 overflow-y-auto py-3">
          {modules.map((m) => {
            const open = shownKey === m.key;
            const here = m.key === activeKey;
            const badge = moduleBadge[m.key] ?? 0;
            const multi = m.sections.length > 1;
            return (
              <div key={m.key} className="mb-0.5">
                <button
                  type="button"
                  onClick={() => setOpenKey(open ? "" : m.key)}
                  aria-expanded={open}
                  className={`side-link w-[calc(100%-16px)] text-start ${here ? "font-semibold !text-white" : ""}`}
                >
                  <Icon name={m.icon} className="h-[19px] w-[19px] shrink-0" />
                  <span className="flex-1 truncate">{m.label}</span>
                  {badge > 0 && (
                    <span className="grid h-[22px] min-w-[22px] place-items-center rounded-full bg-[#c8372d] px-1.5 text-[11.5px] font-bold text-white">{badge > 99 ? "99+" : badge}</span>
                  )}
                  <Icon name="down" className={`h-4 w-4 shrink-0 opacity-70 transition-transform duration-200 ${open ? "rotate-180" : ""}`} />
                </button>
                {open && (
                  <div className="mb-2">
                    {m.sections.map((sec) => (
                      <div key={sec.title} className="py-0.5">
                        {multi && <div className="px-3 pb-1 pt-2 ms-2 text-[12px] text-[#bccbda]">{sec.title}</div>}
                        {sec.items.map((it) => {
                          const on = it.href === activeHref;
                          return (
                            <Link
                              key={it.href}
                              href={it.href}
                              onClick={() => setDrawer(false)}
                              className={`side-link ps-5 ${on ? "is-on" : ""}`}
                              aria-current={on ? "page" : undefined}
                            >
                              <Icon name={it.icon} className={"h-[17px] w-[17px] shrink-0"} />
                              <span className="min-w-0 leading-snug">{it.label}</span>
                            </Link>
                          );
                        })}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </nav>
      </aside>
      {/* Printed pages: the open company's letterhead on top and its name at the bottom of every page (no designer credit on paper).
          In print the wrapper acts as a table so the footer space repeats on each page. */}
      <div className={`pw print:!ps-0 ${pinned ? "lg:ps-[256px]" : ""}`}>
        <div className="pw-h">
          <div className="print-header hidden items-center justify-between border-b-2 pb-3 mb-5 print:flex" style={{ borderColor: company.color }}>
            <div className="flex items-center gap-3.5">
              {printLogo("h-16 w-16")}
              <div className="leading-snug">
                <div className="text-[20px] font-extrabold" style={{ color: company.color }}>{company.name}</div>
                {company.sub && <div className="text-[12px] text-slate-600">{company.sub}</div>}
              </div>
            </div>
            <div className="text-[11px] text-slate-600">{labels.printedOn}: <span className="num" dir="ltr" suppressHydrationWarning>{new Date().toLocaleDateString("en-GB")}</span></div>
          </div>
        </div>
        <div className="pw-b">
          <main className={`app-main mx-auto px-3 pb-8 md:px-6 print:max-w-none print:p-0 ${wide ? "" : "max-w-[1680px]"} ${dash ? "pt-1" : "pt-5"}`}>{children}</main>
        </div>
        <div className="pw-f"><div className="hidden h-16 print:block" /></div>
      </div>
      <div className="print-footer hidden items-center justify-between border-t border-slate-300 pt-1.5 print:flex">
        <span className="flex items-center gap-1.5 text-[10px] font-semibold text-slate-600">{printLogo("h-5 w-5")} {labels.brand}</span>
        <span className="text-[10px] text-slate-500">© {new Date().getFullYear()} · {labels.rights}</span>
      </div>
      <footer className={`print:hidden ${pinned ? "lg:ps-[256px]" : ""}`}>
        <div className={`flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t px-4 py-3 text-[12.5px] md:px-6 ${dash ? "border-white/15 text-[#d6e0ea]" : "border-slate-200 bg-white text-slate-600"}`}>
          <span>© {new Date().getFullYear()} {labels.brand} · {labels.rights}</span>
          <span className="flex items-center gap-2">{labels.by} <DesignerCredit name={labels.designer} role={labels.designerRole} tone={dash ? "dark" : "light"} /></span>
        </div>
      </footer>
    </div>
  );
}

/** A menu in the bar closes once something in it is chosen. */
function closeMenu(e: MouseEvent<HTMLDetailsElement>) {
  if ((e.target as HTMLElement).closest(".menu a")) e.currentTarget.open = false;
}
