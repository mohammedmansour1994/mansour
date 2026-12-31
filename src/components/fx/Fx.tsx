import "./fx.css";
import Link from "next/link";
import type { ReactNode } from "react";
import { getT } from "@/lib/i18n";
import { Icon } from "../Icon";

export const PALETTE = ["#5899da", "#e8743b", "#19a979", "#ed4a7b", "#945ecf", "#13a4b4", "#525df4", "#bf399e", "#8a98a5"];

/** 12,480 → 12.5K. Used on tiles and axes; the exact amount is always one tap away. */
export const short = (v: number, d = 1) => {
  const n = Math.abs(v), s = v < 0 ? "-" : "";
  return n >= 1e6 ? `${s}${+(n / 1e6).toFixed(2)}M` : n >= 1e4 ? `${s}${+(n / 1e3).toFixed(d)}K` : `${s}${Math.round(n).toLocaleString("en-US")}`;
};
export const N = ({ v, d = 1 }: { v: number; d?: number }) => <bdi className="n">{short(v, d)}</bdi>;

/** Page title, its actions and the filter bar. */
export function FxHead({ title, sub, actions, children }: { title: string; sub?: string; actions?: ReactNode; children?: ReactNode }) {
  return (
    <header className="fx-head">
      <div className="fx-top"><div><h1>{title}</h1>{sub && <p>{sub}</p>}</div>{actions && <div className="fx-act">{actions}</div>}</div>
      {children}
    </header>
  );
}

export function FxCard({ title, sub, count, href, kpi, children }: { title: string; sub?: string; count?: ReactNode; href?: string; kpi?: ReactNode; children?: ReactNode }) {
  return (
    <section className="fx-card">
      <header>
        <h2>{href ? <Link href={href}>{title}</Link> : <span>{title}</span>}{count != null && <small>{count}</small>}</h2>
        {sub && <p>{sub}</p>}
        {kpi && <div className="fx-kpi">{kpi}</div>}
      </header>
      {children}
    </section>
  );
}

/** What is late or does not add up, under the tiles. */
export function NeedsYou({ label, items }: { label: string; items: { key: string; name: string; href: string }[] }) {
  if (!items.length) return null;
  return <p className="mt-4 text-sm mut">{label}: {items.map((x, i) => <span key={x.key}>{i > 0 && "، "}<Link href={x.href}>{x.name}</Link></span>)}</p>;
}

/** A square tile of the home screen: an icon, or a live figure, or a small chart. */
export async function Tile({ href, title, sub, icon, num, unit, tone = "", cls = "", children }: { href: string; title: string; sub?: string; icon?: string; num?: ReactNode; unit?: string; tone?: string; cls?: string; children?: ReactNode }) {
  return (
    <Link href={href} className={`fx-tile ${cls}`}>
      <h3>{title}</h3>
      {sub && <p>{sub}</p>}
      {children}
      {num != null && <><div className={`fx-num ${tone}`}>{num}</div><small className="fx-now"><span><Icon name="refresh" />{(await getT())("الآن")}</span><span>{unit}</span></small></>}
      {icon && <Icon name={icon} />}
    </Link>
  );
}

const nice = (v: number) => { const p = 10 ** Math.floor(Math.log10(v)), m = v / p; return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * p; };

/** Grouped columns with an axis. Hovering a group shows its figures. */
export function Columns({ data, series, height = 170, fmt }: { data: { label: string; v: number[]; href?: string }[]; series: { name: string; color: string }[]; height?: number; fmt: (n: number) => string }) {
  const all = data.flatMap((d) => d.v), top = Math.max(0, ...all), low = Math.min(0, ...all);
  if (!top && !low) return null;
  const step = nice((top - low) / 4), hi = Math.ceil(top / step) * step, lo = Math.floor(low / step) * step, y = (v: number) => ((hi - v) / (hi - lo)) * 100;
  const ticks = Array.from({ length: Math.round((hi - lo) / step) + 1 }, (_, i) => hi - i * step), w = 80 / series.length;
  return (
    <>
      <div className="fx-col">
        <div className="fx-ax" style={{ height }} aria-hidden>{ticks.map((k) => <span key={k} style={{ top: `${y(k)}%` }}>{short(k)}</span>)}</div>
        <div className="fx-pl" style={{ height }}>
          {ticks.map((k) => <hr key={k} className={Math.abs(k) < step / 1e6 ? "z" : ""} style={{ top: `${y(k)}%` }} />)}
          {data.map((d, i) => (
            <div key={i} title={`${d.label}\n${series.map((s, j) => `${s.name}: ${fmt(d.v[j])}`).join("\n")}`}>
              {d.v.map((v, j) => <i key={j} style={{ background: series[j].color, insetInlineStart: `${10 + j * w}%`, width: `calc(${w}% - 1px)`, top: `${y(Math.max(v, 0))}%`, height: `${y(Math.min(v, 0)) - y(Math.max(v, 0))}%` }} />)}
            </div>
          ))}
        </div>
        <div className="fx-lb">{data.map((d, i) => <span key={i} title={d.label}>{d.label}</span>)}</div>
      </div>
      {series.length > 1 && <Legend items={series} />}
    </>
  );
}

export const Legend = ({ items }: { items: { name: string; color: string }[] }) => <div className="fx-lg">{items.map((s) => <span key={s.name}><i style={{ background: s.color }} />{s.name}</span>)}</div>;

export function Donut({ data, fmt, center, legend = true }: { data: { name: string; value: number; color?: string; href?: string }[]; fmt: (n: number) => string; center?: string; legend?: boolean }) {
  const list = data.filter((d) => d.value > 0), sum = list.reduce((s, d) => s + d.value, 0), C = 2 * Math.PI * 40;
  if (!sum) return null;
  const starts = list.map((_, i) => list.slice(0, i).reduce((s, d) => s + d.value, 0));
  return (
    <div className="fx-dn">
      <svg viewBox="0 0 100 100" role="img" aria-label={list.map((d) => `${d.name}: ${fmt(d.value)}`).join("، ")}>
        {list.map((d, i) => { const L = (d.value / sum) * C; return <circle key={d.name} cx="50" cy="50" r="40" fill="none" stroke={d.color ?? PALETTE[i % 9]} strokeWidth="17" strokeDasharray={`${Math.max(L - (list.length > 1 ? 0.8 : 0), 0.5)} ${C}`} strokeDashoffset={-(starts[i] / sum) * C} transform="rotate(-90 50 50)"><title>{`${d.name}: ${fmt(d.value)}`}</title></circle>; })}
        {center && <text x="50" y="54.500" textAnchor="middle" fontSize="13" fill="currentColor" direction="ltr">{center}</text>}
      </svg>
      {legend && <ul>{list.map((d, i) => <li key={d.name}><i style={{ background: d.color ?? PALETTE[i % 9] }} /><span>{d.href ? <Link href={d.href}>{d.name}</Link> : d.name}</span><b className="n">{fmt(d.value)}</b></li>)}</ul>}
    </div>
  );
}

/** Horizontal bars; each row may stack several parts. */
export function HBars({ rows, max, fmt }: { rows: { name: string; parts: { v: number; color: string }[]; href?: string; text?: string }[]; max?: number; fmt: (n: number) => string }) {
  const top = max ?? Math.max(...rows.map((r) => r.parts.reduce((s, p) => s + Math.max(p.v, 0), 0)), 0.001);
  return (
    <div className="fx-hb">
      {rows.map((r, i) => {
        const body = <><p><span>{r.name}</span><b className="n">{r.text ?? fmt(r.parts.reduce((s, p) => s + p.v, 0))}</b></p><u>{r.parts.map((p, j) => <i key={j} title={fmt(p.v)} style={{ background: p.color, width: `${(Math.max(p.v, 0) / top) * 100}%` }} />)}</u></>;
        return r.href ? <Link key={i} href={r.href}>{body}</Link> : <div key={i}>{body}</div>;
      })}
    </div>
  );
}

export const Line = ({ a, b }: { a: number[]; b?: number[] }) => {
  const all = [...a, ...(b ?? [])], hi = Math.max(...all), lo = Math.min(...all, 0), pt = (l: number[]) => l.map((v, i) => `${(i / Math.max(l.length - 1, 1)) * 100},${46 - ((v - lo) / (hi - lo || 1)) * 42}`).join(" ");
  return <svg viewBox="0 0 100 50" preserveAspectRatio="none" style={{ width: "100%", height: 74, marginTop: "auto" }} aria-hidden><polyline points={pt(a)} fill="none" stroke="#2c6ba3" strokeWidth="2" vectorEffect="non-scaling-stroke" />{b && <polyline points={pt(b)} fill="none" stroke="#e8743b" strokeWidth="2" strokeDasharray="5 3" vectorEffect="non-scaling-stroke" />}</svg>;
};
