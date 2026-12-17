"use client";

import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, ComposedChart, Legend, Line, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";

const fmt = (locale: string) => (v: number) => Number(v).toLocaleString(locale, { maximumFractionDigits: 0 });

/** Revenue vs expenses (and profit) by month. */
export function TrendChart({
  data,
  labels,
  rtl,
  locale,
}: {
  data: { label: string; revenue: number; expense: number; profit: number }[];
  labels: { revenue: string; expense: string; profit: string };
  rtl: boolean;
  locale: string;
}) {
  return (
    <div className="h-[300px] w-full" dir="ltr">
      <ResponsiveContainer>
        <AreaChart data={data} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id="gRev" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#4f46e5" stopOpacity={0.28} />
              <stop offset="100%" stopColor="#4f46e5" stopOpacity={0} />
            </linearGradient>
            <linearGradient id="gExp" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#ff6f59" stopOpacity={0.2} />
              <stop offset="100%" stopColor="#ff6f59" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke="#e2e8f0" strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="label" reversed={rtl} tick={{ fontSize: 12, fill: "#64748b" }} axisLine={false} tickLine={false} />
          <YAxis orientation={rtl ? "right" : "left"} tickFormatter={fmt(locale)} tick={{ fontSize: 12, fill: "#64748b" }} axisLine={false} tickLine={false} width={64} />
          <Tooltip formatter={(v) => fmt(locale)(Number(v))} contentStyle={{ borderRadius: 12, border: "1px solid #e2e8f0", fontSize: 13 }} />
          <Legend wrapperStyle={{ fontSize: 13 }} />
          <Area type="monotone" dataKey="revenue" name={labels.revenue} stroke="#4f46e5" strokeWidth={2.5} fill="url(#gRev)" />
          <Area type="monotone" dataKey="expense" name={labels.expense} stroke="#ff6f59" strokeWidth={2.5} fill="url(#gExp)" />
          <Area type="monotone" dataKey="profit" name={labels.profit} stroke="#4f46e5" strokeWidth={2} strokeDasharray="5 4" fill="none" />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Share of a whole (e.g. expenses by category). */
export function Donut({
  data,
  locale,
  colors,
  center,
  stack = false,
}: {
  data: { name: string; value: number }[];
  locale: string;
  colors: string[];
  center?: string;
  /** Always put the legend under the ring (for narrow cards). */
  stack?: boolean;
}) {
  const total = data.reduce((s, d) => s + d.value, 0);
  return (
    <div className={`flex flex-col items-center gap-4 ${stack ? "" : "sm:flex-row"}`}>
      <div className="relative h-[200px] w-[200px] shrink-0" dir="ltr">
        <ResponsiveContainer>
          <PieChart>
            <Pie data={data} dataKey="value" nameKey="name" innerRadius={62} outerRadius={92} paddingAngle={2} stroke="none">
              {data.map((_, i) => (
                <Cell key={i} fill={colors[i % colors.length]} />
              ))}
            </Pie>
            <Tooltip formatter={(v) => fmt(locale)(Number(v))} contentStyle={{ borderRadius: 12, fontSize: 13 }} />
          </PieChart>
        </ResponsiveContainer>
        {center && (
          <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
            <div>
              <div className="num text-lg font-bold text-slate-900">{fmt(locale)(total)}</div>
              <div className="text-[11px] text-slate-500">{center}</div>
            </div>
          </div>
        )}
      </div>
      <ul className="w-full space-y-1.5 text-sm">
        {data.map((d, i) => (
          <li key={d.name} className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: colors[i % colors.length] }} />
              {d.name}
            </span>
            <span className="num text-slate-600">
              {fmt(locale)(d.value)} <span className="text-slate-400">· {total ? Math.round((d.value / total) * 100) : 0}%</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Horizontal bars: actual vs budget per item. */
export function BudgetBars({
  data,
  labels,
  locale,
}: {
  data: { name: string; actual: number; budget: number }[];
  labels: { actual: string; budget: string };
  locale: string;
}) {
  return (
    <div className="w-full" style={{ height: Math.max(200, data.length * 44) }} dir="ltr">
      <ResponsiveContainer>
        <BarChart data={data} layout="vertical" margin={{ top: 0, right: 12, left: 8, bottom: 0 }} barGap={2}>
          <CartesianGrid stroke="#eef2f1" horizontal={false} />
          <XAxis type="number" tickFormatter={fmt(locale)} tick={{ fontSize: 11, fill: "#64748b" }} axisLine={false} tickLine={false} />
          <YAxis type="category" dataKey="name" width={140} tick={{ fontSize: 12, fill: "#334155" }} axisLine={false} tickLine={false} />
          <Tooltip formatter={(v) => fmt(locale)(Number(v))} contentStyle={{ borderRadius: 12, fontSize: 13 }} />
          <Legend wrapperStyle={{ fontSize: 13 }} />
          <Bar dataKey="budget" name={labels.budget} fill="#cbd5e1" radius={[0, 6, 6, 0]} barSize={12} />
          <Bar dataKey="actual" name={labels.actual} radius={[0, 6, 6, 0]} barSize={12}>
            {data.map((d, i) => (
              <Cell key={i} fill={d.budget && d.actual > d.budget ? "#ff6f59" : "#4f46e5"} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Per month: budget, actual (past months) and forecast (coming months), with a line for the variance. */
export function ForecastChart({
  data,
  labels,
  locale,
  rtl,
}: {
  data: { label: string; budget: number; actual: number | null; forecast: number | null; variance: number | null }[];
  labels: { budget: string; actual: string; forecast: string; variance: string };
  locale: string;
  rtl?: boolean;
}) {
  const rows = rtl ? [...data].reverse() : data;
  return (
    <div className="h-[320px] w-full" dir="ltr">
      <ResponsiveContainer>
        <ComposedChart data={rows} margin={{ top: 10, right: 8, left: 8, bottom: 0 }} barGap={3}>
          <defs>
            <linearGradient id="fcActual" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#6366f1" />
              <stop offset="100%" stopColor="#3730a3" />
            </linearGradient>
            <linearGradient id="fcForecast" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#fcd34d" />
              <stop offset="100%" stopColor="#f5b83d" />
            </linearGradient>
          </defs>
          <CartesianGrid stroke="#e5e7f5" vertical={false} />
          <XAxis dataKey="label" tick={{ fontSize: 12, fill: "#64748b" }} axisLine={false} tickLine={false} />
          <YAxis orientation={rtl ? "right" : "left"} tickFormatter={fmt(locale)} tick={{ fontSize: 11, fill: "#64748b" }} axisLine={false} tickLine={false} width={64} />
          <Tooltip formatter={(v) => (v == null ? "—" : fmt(locale)(Number(v)))} contentStyle={{ borderRadius: 12, fontSize: 13 }} />
          <Legend wrapperStyle={{ fontSize: 13 }} />
          <Bar dataKey="budget" name={labels.budget} fill="#cbd5e1" radius={[6, 6, 0, 0]} barSize={14} />
          <Bar dataKey="actual" name={labels.actual} fill="url(#fcActual)" radius={[6, 6, 0, 0]} barSize={14} />
          <Bar dataKey="forecast" name={labels.forecast} fill="url(#fcForecast)" radius={[6, 6, 0, 0]} barSize={14} />
          <Line type="monotone" dataKey="variance" name={labels.variance} stroke="#e11d48" strokeWidth={2.5} dot={{ r: 3 }} connectNulls={false} />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Revenue and expense bars with the profit line, by month (blue enterprise palette). */
export function PerfChart({
  data,
  labels,
  locale,
}: {
  data: { label: string; revenue: number; expense: number; profit: number }[];
  labels: { revenue: string; expense: string; profit: string };
  locale: string;
}) {
  const f = fmt(locale);
  const c = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });
  const items = [
    { l: labels.revenue, el: <span className="h-3 w-3 rounded-full bg-[#1a73e8]" /> },
    { l: labels.expense, el: <span className="h-3 w-3 rounded-full bg-[#9ccaf7]" /> },
    { l: labels.profit, el: <span className="h-2.5 w-2.5 rotate-45 bg-[#1e3a8a]" /> },
  ];
  return (
    <div>
      <div className="mb-1 flex items-center justify-center gap-5 text-[13.5px] text-[#0b1b3f]">
        {items.map((x) => (
          <span key={x.l} className="inline-flex items-center gap-1.5">{x.el}{x.l}</span>
        ))}
      </div>
      <div className="h-[220px] w-full" dir="ltr">
        <ResponsiveContainer>
          <ComposedChart data={data} margin={{ top: 8, right: 4, left: -8, bottom: 0 }} barGap={0} barCategoryGap="22%">
            <CartesianGrid vertical={false} stroke="#e8eef8" />
            <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 12.5, fill: "#0b1b3f" }} />
            <YAxis tickLine={false} axisLine={false} width={48} tick={{ fontSize: 12, fill: "#0b1b3f" }} tickFormatter={(v) => c.format(Number(v))} />
            <Tooltip formatter={(v) => f(Number(v))} contentStyle={{ borderRadius: 12, fontSize: 13 }} />
            <Bar dataKey="revenue" name={labels.revenue} fill="#1a73e8" radius={[3, 3, 0, 0]} maxBarSize={22} />
            <Bar dataKey="expense" name={labels.expense} fill="#9ccaf7" radius={[3, 3, 0, 0]} maxBarSize={22} />
            <Line dataKey="profit" name={labels.profit} stroke="#1e3a8a" strokeWidth={2.5} dot={{ r: 5, fill: "#1e3a8a", stroke: "#1e3a8a" }} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

/** Ring with the total in the middle and a name / percent legend beside it. */
export function RefDonut({ data, locale, colors, unit }: { data: { name: string; value: number }[]; locale: string; colors: string[]; unit: string }) {
  const total = data.reduce((s, d) => s + d.value, 0);
  const c = new Intl.NumberFormat(locale, { notation: "compact", maximumFractionDigits: 1 });
  return (
    <div className="flex flex-col items-center gap-5 sm:flex-row">
      <div className="relative h-[190px] w-[190px] shrink-0" dir="ltr">
        <ResponsiveContainer>
          <PieChart>
            <Pie data={data} dataKey="value" nameKey="name" innerRadius={60} outerRadius={92} startAngle={90} endAngle={-270} stroke="#fff" strokeWidth={2} isAnimationActive={false}>
              {data.map((_, i) => (
                <Cell key={i} fill={colors[i % colors.length]} />
              ))}
            </Pie>
            <Tooltip formatter={(v) => fmt(locale)(Number(v))} contentStyle={{ borderRadius: 12, fontSize: 13 }} />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
          <div>
            <div className="num text-[24px] font-black leading-none text-[#0b1b3f]">{c.format(total)}</div>
            <div className="mt-1 text-[14px] font-extrabold text-[#0b1b3f]">{unit}</div>
          </div>
        </div>
      </div>
      <ul className="w-full space-y-3.5 text-[14.5px]">
        {data.map((d, i) => (
          <li key={d.name} className="flex items-center justify-between gap-3">
            <span className="flex min-w-0 items-center gap-2.5 text-[#0b1b3f]">
              <span className="h-3.5 w-3.5 shrink-0 rounded-full" style={{ background: colors[i % colors.length] }} />
              <span className="truncate">{d.name}</span>
            </span>
            <span className="num font-bold text-[#0b1b3f]">{total ? Math.round((d.value / total) * 100) : 0}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Small trend line with dots and a soft fill, for the KPI cards. */
export function RefSpark({ values, color }: { values: number[]; color: string }) {
  const w = 170, h = 50;
  const min = Math.min(...values), max = Math.max(...values);
  const pts = values.map((v, i) => [(i / (values.length - 1)) * w, h - 4 - ((v - min) / (max - min || 1)) * (h - 12)]);
  const line = pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const id = `rs${color.slice(1)}`;
  return (
    <svg viewBox={`-4 -4 ${w + 8} ${h + 4}`} className="h-[52px] w-[58%] max-w-[190px] shrink-0 overflow-visible" preserveAspectRatio="none" aria-hidden>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity={0.35} />
          <stop offset="100%" stopColor={color} stopOpacity={0} />
        </linearGradient>
      </defs>
      <polygon points={`0,${h} ${line} ${w},${h}`} fill={`url(#${id})`} />
      <polyline points={line} fill="none" stroke={color} strokeWidth={2.2} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      {pts.map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r={i === pts.length - 1 ? 3.6 : 2.6} fill={color} />
      ))}
    </svg>
  );
}

/** Net cash movement by month as a soft area line. */
export function CashFlowChart({ data, locale }: { data: { label: string; value: number }[]; locale: string }) {
  const f = fmt(locale);
  return (
    <div className="mt-2 h-[180px] w-full" dir="ltr">
      <ResponsiveContainer>
        <AreaChart data={data} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
          <defs>
            <linearGradient id="gCash" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#1a73e8" stopOpacity={0.35} />
              <stop offset="100%" stopColor="#1a73e8" stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke="#e8eef8" />
          <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 12.5, fill: "#0b1b3f" }} />
          <YAxis tickLine={false} axisLine={false} width={48} tick={{ fontSize: 12, fill: "#0b1b3f" }} tickFormatter={(v) => new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 }).format(Number(v))} />
          <Tooltip formatter={(v) => f(Number(v))} contentStyle={{ borderRadius: 12, fontSize: 13 }} />
          <Area dataKey="value" stroke="#1a6ae0" strokeWidth={3} fill="url(#gCash)" dot={{ r: 4.5, fill: "#1a6ae0", stroke: "#1a6ae0" }} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
