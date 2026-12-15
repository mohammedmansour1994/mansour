import Link from "next/link";
import type { ReactNode } from "react";
import { Icon } from "./Icon";
import { MODULE_THEME, type ModuleKey } from "@/lib/theme";
import { getT } from "@/lib/i18n";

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
  return (
    <div className="rise mb-7 flex flex-wrap items-center justify-between gap-4">
      <div className="flex items-center gap-4">
        {icon && (
          <div className={`grid h-12 w-12 place-items-center rounded-2xl ${th.badge} text-white shadow-lg shadow-slate-900/10`}>
            <Icon name={icon} className="h-6 w-6" />
          </div>
        )}
        <div>
          <h1 className="text-[26px] font-bold leading-tight tracking-tight text-slate-900">{title}</h1>
          {subtitle && <p className="mt-0.5 text-sm text-slate-500">{subtitle}</p>}
        </div>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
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
  const body = (
    <div className="card rise-2 group h-full p-5 transition hover:-translate-y-0.5 hover:shadow-lg">
      <div className="flex items-start justify-between gap-3">
        <div className="text-[13px] font-medium text-slate-500">{label}</div>
        <div className={`grid h-9 w-9 place-items-center rounded-xl ${th.soft} ${th.text}`}>
          <Icon name={icon} className="h-[18px] w-[18px]" />
        </div>
      </div>
      <div className={`num mt-2 text-[26px] font-bold leading-tight tracking-tight ${negative ? "text-coral" : "text-slate-900"}`}>{value}</div>
      {delta && (
        <div className={`mt-1.5 inline-flex items-center gap-1 text-xs font-medium ${(delta.good ?? delta.up) ? "text-emerald-600" : "text-coral"}`}>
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
  teal: "bg-teal-50 text-teal-700 ring-teal-200",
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
