import Link from "next/link";
import type { ReactNode } from "react";
import { Icon, Icon3D } from "./Icon";
import type { ModuleKey } from "@/lib/theme";
import { getT } from "@/lib/i18n";
import { Field, btnCls, inputCls } from "./form";

export { Field, btnCls, inputCls };

export function PageHeader({
  title,
  subtitle,
  actions,
  icon,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  /** Section of the system the page belongs to. */
  module?: ModuleKey;
  icon?: string;
}) {
  return (
    <div className="mb-5 flex flex-wrap items-center justify-between gap-x-4 gap-y-3 pt-1">
      <div className="flex min-w-0 items-center gap-3">
        {icon && (
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-[5px] border border-slate-200 bg-white text-[var(--deep)] print:hidden">
            <Icon name={icon} className="h-[22px] w-[22px]" />
          </span>
        )}
        <div className="min-w-0">
          <h1 className="text-[22px] font-semibold leading-snug text-slate-900 md:text-[25px]">{title}</h1>
          {subtitle && <p className="text-[14px] text-slate-600">{subtitle}</p>}
        </div>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2 print:hidden">{actions}</div>}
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
  delta,
  href,
  negative,
  spark,
}: {
  label: string;
  value: ReactNode;
  icon: string;
  module?: ModuleKey;
  delta?: { text: string; up: boolean; good?: boolean };
  href?: string;
  negative?: boolean;
  /** A few values (oldest first) drawn as a small trend line. */
  spark?: number[];
}) {
  const body = (
    <div className="card group relative h-full overflow-hidden p-4 md:p-5">
      <div className="relative flex items-start gap-3.5">
        <Icon3D name={icon} c1="#fff" size={42} />
        <div className="min-w-0 flex-1">
          <div className="text-[13px] font-medium text-slate-500">{label}</div>
          <div className={`num mt-0.5 text-[24px] font-semibold leading-tight md:text-[26px] ${negative ? "text-coral" : "text-slate-900"}`}>{value}</div>
          {delta && (
            <div className={`mt-1 inline-flex items-center gap-1 text-xs font-bold ${(delta.good ?? delta.up) ? "text-emerald-600" : "text-rose-600"}`}>
              <span aria-hidden>{delta.up ? "▲" : "▼"}</span>
              {delta.text}
            </div>
          )}
        </div>
      </div>
      {spark && spark.length > 1 && <Sparkline values={spark} color={negative ? "#c8492f" : "#1f6fb5"} />}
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

function Sparkline({ values, color }: { values: number[]; color: string }) {
  const w = 120, h = 34;
  const min = Math.min(...values), max = Math.max(...values);
  const pts = values.map((v, i) => [(i / (values.length - 1)) * w, h - 3 - ((v - min) / (max - min || 1)) * (h - 8)]);
  const line = pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const id = `sp${Math.abs(values.reduce((a, v) => (a * 31 + Math.round(v)) | 0, 7))}`;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="pointer-events-none mt-2 block h-8 w-full print:hidden" preserveAspectRatio="none" aria-hidden>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={color} stopOpacity="0.25" />
          <stop offset="1" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <polygon points={`0,${h} ${line} ${w},${h}`} fill={`url(#${id})`} />
      <polyline points={line} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={pts[pts.length - 1][0]} cy={pts[pts.length - 1][1]} r="2.6" fill={color} />
    </svg>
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
