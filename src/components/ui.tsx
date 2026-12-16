import Link from "next/link";
import type { ReactNode } from "react";
import { Icon } from "./Icon";
import { MODULE_THEME, type ModuleKey } from "@/lib/theme";
import { getT } from "@/lib/i18n";
import { Dots, ModuleArt } from "./Illustrations";

export function PageHeader({
  title,
  subtitle,
  actions,
  module = "home",
  icon,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  module?: ModuleKey;
  icon?: string;
}) {
  const th = MODULE_THEME[module];
  const [g1, g2, g3] = th.grad;
  return (
    <div
      className="rise shine relative mb-7 overflow-hidden rounded-[30px] p-5 text-white shadow-xl ring-1 ring-white/15 md:p-7 print:rounded-none print:!bg-none print:!bg-transparent print:!shadow-none print:ring-0 print:p-0 print:text-black print:shadow-none"
      style={{ background: `radial-gradient(120% 140% at 100% 0%, ${g3}55 0%, transparent 45%), linear-gradient(120deg, ${g1} 0%, ${g2} 58%, ${g3} 130%)`, boxShadow: `0 24px 50px -22px ${g2}aa, inset 0 1px 0 rgb(255 255 255 / 0.18)` }}
    >
      <Dots className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.09] print:hidden" />
      <div aria-hidden className="orb pointer-events-none absolute -end-16 -top-20 h-56 w-56 rounded-full bg-white/10 blur-2xl print:hidden" />
      <svg aria-hidden viewBox="0 0 200 200" className="pointer-events-none absolute -start-10 -top-16 h-52 w-52 opacity-[0.12] print:hidden"><circle cx="100" cy="100" r="70" fill="none" stroke="#fff" strokeWidth="1.5" /><circle cx="100" cy="100" r="95" fill="none" stroke="#fff" strokeWidth="1" strokeDasharray="4 6" /></svg>
      <div aria-hidden className="orb pointer-events-none absolute -bottom-24 end-1/3 h-48 w-48 rounded-full blur-3xl print:hidden" style={{ background: `${g3}55` }} />
      <ModuleArt module={module} className="float pointer-events-none absolute bottom-1 end-6 hidden h-[88%] max-h-32 w-auto opacity-95 drop-shadow-2xl xl:block print:hidden" />
      <div className="relative z-[1] flex flex-wrap items-center justify-between gap-4 xl:pe-56">
        <div className="flex min-w-0 items-center gap-4">
          {icon && (
            <div className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-white/30 to-white/5 text-white shadow-[0_10px_24px_-10px_rgb(0_0_0/0.5)] ring-1 ring-white/30 backdrop-blur print:hidden">
              <Icon name={icon} className="h-7 w-7" />
            </div>
          )}
          <div className="min-w-0">
            <h1 className="text-[26px] font-extrabold leading-tight tracking-tight drop-shadow-sm md:text-[32px]">{title}</h1>
            {subtitle && <p className="mt-1 text-sm text-white/80 print:text-slate-500">{subtitle}</p>}
          </div>
        </div>
        {actions && <div className="banner-actions flex flex-wrap items-center gap-2 print:hidden">{actions}</div>}
      </div>
    </div>
  );
}

export function Card({
  title,
  subtitle,
  children,
  actions,
  className = "",
  pad = true,
}: {
  title?: string;
  subtitle?: string;
  children: ReactNode;
  actions?: ReactNode;
  className?: string;
  pad?: boolean;
}) {
  return (
    <section className={`card rise-2 mb-6 ${pad ? "p-5 md:p-6" : ""} ${className}`}>
      {(title || actions) && (
        <div className={`mb-4 flex flex-wrap items-center justify-between gap-2 ${pad ? "" : "px-5 pt-5 md:px-6"}`}>
          <div>
            {title && <h2 className="text-[16px] font-semibold text-slate-800">{title}</h2>}
            {subtitle && <p className="text-xs text-slate-500">{subtitle}</p>}
          </div>
          {actions}
        </div>
      )}
      {children}
    </section>
  );
}

export function Kpi({
  label,
  value,
  icon,
  module = "home",
  delta,
  href,
  negative,
}: {
  label: string;
  value: ReactNode;
  icon: string;
  module?: ModuleKey;
  delta?: { text: string; up: boolean; good?: boolean };
  href?: string;
  negative?: boolean;
}) {
  const th = MODULE_THEME[module];
  const [, g2, g3] = th.grad;
  const body = (
    <div className="card rise-2 group relative h-full overflow-hidden p-5 transition duration-200 hover:-translate-y-1 hover:shadow-xl">
      <div aria-hidden className="pointer-events-none absolute -end-10 -top-10 h-28 w-28 rounded-full opacity-[0.12] transition group-hover:scale-125" style={{ background: g2 }} />
      <div aria-hidden className="absolute inset-x-5 top-0 h-[3px] rounded-b-full" style={{ background: `linear-gradient(90deg, transparent, ${g2}, ${g3}, transparent)` }} />
      <div className="relative flex items-start justify-between gap-3">
        <div className="text-[13px] font-medium text-slate-500">{label}</div>
        <div className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl text-white shadow-md ring-1 ring-white/40 transition duration-300 group-hover:rotate-6 group-hover:scale-110" style={{ background: `linear-gradient(135deg, ${g3}, ${g2})`, boxShadow: `0 10px 22px -8px ${g2}, inset 0 1px 0 rgb(255 255 255 / 0.4)` }}>
          <Icon name={icon} className="h-[19px] w-[19px]" />
        </div>
      </div>
      <div className={`num relative mt-2 text-[28px] font-extrabold leading-tight tracking-tight ${negative ? "text-coral" : "text-slate-900"}`}>{value}</div>
      {delta && (
        <div className={`relative mt-1.5 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold ${(delta.good ?? delta.up) ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"}`}>
          <Icon name={delta.up ? "up" : "dn"} className="h-3.5 w-3.5" />
          {delta.text}
        </div>
      )}
    </div>
  );
  return href ? (
    <Link href={href} className="block">
      {body}
    </Link>
  ) : (
    body
  );
}

export function ButtonLink({
  href,
  children,
  variant = "primary",
  icon,
}: {
  href: string;
  children: ReactNode;
  variant?: "primary" | "secondary";
  icon?: string;
}) {
  return (
    <Link href={href} className={variant === "primary" ? btnCls : btnSecondaryCls}>
      {icon && <Icon name={icon} className="h-4 w-4" />}
      {children}
    </Link>
  );
}

export const inputCls =
  "h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-brand focus:ring-4 focus:ring-brand/10";
export const btnCls =
  "inline-flex h-10 items-center gap-2 rounded-xl bg-brand px-4 text-sm font-semibold text-white shadow-sm shadow-brand/20 transition hover:bg-brand-600 active:scale-[.98] disabled:opacity-50";
export const btnSecondaryCls =
  "inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 transition hover:border-slate-300 hover:bg-slate-50";
export const btnDangerCls =
  "inline-flex h-9 items-center gap-1.5 rounded-lg border border-rose-200 bg-white px-3 text-sm text-rose-700 transition hover:bg-rose-50";

const TONES = {
  slate: "bg-slate-100 text-slate-700 ring-slate-200",
  green: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  amber: "bg-amber-50 text-amber-800 ring-amber-200",
  red: "bg-rose-50 text-rose-700 ring-rose-200",
  indigo: "bg-indigo-50 text-indigo-700 ring-indigo-200",
  blue: "bg-sky-50 text-sky-700 ring-sky-200",
  violet: "bg-violet-50 text-violet-700 ring-violet-200",
};
export type Tone = keyof typeof TONES;

export function Badge({ children, tone = "slate" }: { children: ReactNode; tone?: Tone }) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${TONES[tone]}`}>
      {children}
    </span>
  );
}

/** Days from today until a date (negative = already expired). */
export function daysUntil(date: string | null | undefined) {
  if (!date) return null;
  const d = new Date(date + "T00:00:00");
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.round((d.getTime() - today.getTime()) / 86400000);
}

export async function ExpiryBadge({ date }: { date: string | null | undefined }) {
  const t = await getT();
  const n = daysUntil(date);
  if (n === null) return <span className="text-slate-400">—</span>;
  const en = t("يوم") !== "يوم";
  if (n < 0) return <Badge tone="red">{date} · {en ? `expired ${-n}d ago` : `منتهي منذ ${-n} يوم`}</Badge>;
  if (n <= 30) return <Badge tone="amber">{date} · {en ? `${n}d left` : `باقي ${n} يوم`}</Badge>;
  return <span className="num text-sm text-slate-700">{date}</span>;
}

export async function Table({ head, children, empty }: { head: string[]; children: ReactNode; empty?: boolean }) {
  const t = await getT();
  return (
    <div className="card rise-2 overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/80 text-slate-500">
              {head.map((h, i) => (
                <th key={i} className="whitespace-nowrap px-4 py-3 text-start text-xs font-semibold">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">{children}</tbody>
        </table>
      </div>
      {empty && (
        <div className="grid place-items-center gap-2 p-10 text-sm text-slate-500">
          <Icon name="documents" className="h-8 w-8 text-slate-300" />
          {t("لا توجد بيانات بعد.")}
        </div>
      )}
    </div>
  );
}

export function Td({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <td className={`whitespace-nowrap px-4 py-3 ${className}`}>{children}</td>;
}

export function Flash({ ok, error }: { ok?: string; error?: string }) {
  if (error)
    return (
      <div className="rise mb-5 flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
        <Icon name="bad" className="h-4 w-4" />
        {error}
      </div>
    );
  if (ok)
    return (
      <div className="rise mb-5 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
        <Icon name="ok" className="h-4 w-4" />
        {ok}
      </div>
    );
  return null;
}

export function Field({ label, children, className = "" }: { label: string; children: ReactNode; className?: string }) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1.5 block text-[13px] font-medium text-slate-600">{label}</span>
      {children}
    </label>
  );
}

export function Dl({ rows }: { rows: [string, ReactNode][] }) {
  return (
    <dl className="divide-y divide-slate-100 text-sm">
      {rows.map(([k, v], i) => (
        <div key={i} className="flex items-center justify-between gap-3 py-2.5">
          <dt className="text-slate-500">{k}</dt>
          <dd className="text-end font-medium text-slate-800">{v}</dd>
        </div>
      ))}
    </dl>
  );
}
