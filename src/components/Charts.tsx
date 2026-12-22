"use client";

import dynamic from "next/dynamic";
import type { ComponentProps } from "react";

// The chart library is the heaviest file of the system, so it loads after the page is on screen.
// Until then each chart shows a quiet box of the same height, so nothing jumps.
const box = (h: number) =>
  function ChartLoading() {
    return <div aria-hidden className="w-full animate-pulse rounded-2xl bg-slate-100/70" style={{ height: h }} />;
  };

export const TrendChart = dynamic(() => import("./ChartsImpl").then((m) => m.TrendChart), { ssr: false, loading: box(300) });
export const Donut = dynamic(() => import("./ChartsImpl").then((m) => m.Donut), { ssr: false, loading: box(200) });
export const ForecastChart = dynamic(() => import("./ChartsImpl").then((m) => m.ForecastChart), { ssr: false, loading: box(320) });
export const PerfChart = dynamic(() => import("./ChartsImpl").then((m) => m.PerfChart), { ssr: false, loading: box(246) });
export const RefDonut = dynamic(() => import("./ChartsImpl").then((m) => m.RefDonut), { ssr: false, loading: box(190) });
export const CashFlowChart = dynamic(() => import("./ChartsImpl").then((m) => m.CashFlowChart), { ssr: false, loading: box(180) });

const Bars = dynamic(() => import("./ChartsImpl").then((m) => m.BudgetBars), { ssr: false });
/** Horizontal bars: actual vs budget per item. Its height depends on the number of rows. */
export function BudgetBars(props: ComponentProps<typeof Bars>) {
  return (
    <div style={{ minHeight: Math.max(200, props.data.length * 44) }}>
      <Bars {...props} />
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
