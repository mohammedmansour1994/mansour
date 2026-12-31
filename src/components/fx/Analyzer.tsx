"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ExcelButton, type Cell } from "../ExcelButton";
import { Icon } from "../Icon";

type Dim = "type" | "group" | "account" | "month" | "source" | "party" | "person" | "center" | "company" | "entry";
/** Amounts are in thousandths, so sums are exact. */
export type AnLine = Record<Dim, string> & { id: string; no: number; date: string; text: string; d: number; c: number };
type Measure = "debit" | "credit" | "net" | "count";
type Node = { key: string; label: string; depth: number; lines: AnLine[]; kids: Node[] };
type L = Record<"dims" | "rows" | "cols" | "avail" | "noCol" | "measures" | Measure | "total" | "add" | "remove" | "up" | "down" | "data" | "chart" | "excel" | "none" | "entries" | "close" | "other" | "pick" | "chartFor" | "debitCredit" | "date" | "text" | "more" | "search" | "expand" | "fold", string>;

const SEP = "\u001f", MAXCOL = 12;
const measure = (ls: AnLine[], m: Measure) => { if (m === "count") return new Set(ls.map((l) => l.id)).size; let s = 0; for (const l of ls) s += m === "debit" ? l.d : m === "credit" ? l.c : l.d - l.c; return s / 1000; };
const fmt = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 3 });

function build(lines: AnLine[], dims: Dim[], depth = 0, prefix = ""): Node[] {
  if (depth >= dims.length) return [];
  const m = new Map<string, AnLine[]>();
  for (const l of lines) { const k = l[dims[depth]]; const a = m.get(k); if (a) a.push(l); else m.set(k, [l]); }
  return [...m].sort(([a], [b]) => a.localeCompare(b, "ar", { numeric: true })).map(([label, ls]) => { const key = prefix + SEP + label; return { key, label, depth, lines: ls, kids: build(ls, dims, depth + 1, key) }; });
}

export function Analyzer({ lines: all, dims, rtl, group, name, L }: { lines: AnLine[]; dims: [string, string][]; rtl: boolean; group: boolean; name: string; L: L }) {
  const [rows, setRows] = useState<Dim[]>(group ? ["company", "group"] : ["type", "group", "account"]);
  const [col, setCol] = useState<Dim | "">("");
  const [ms, setMs] = useState<Measure[]>(["debit", "credit", "net"]);
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [view, setView] = useState<"data" | "chart">("data");
  const [q, setQ] = useState("");
  const [cell, setCell] = useState<{ title: string; lines: AnLine[]; key: string } | null>(null);
  const label = Object.fromEntries(dims) as Record<Dim, string>;
  const lines = useMemo(() => { const w = q.trim().toLowerCase(); return w ? all.filter((l) => dims.some(([d]) => l[d as Dim].toLowerCase().includes(w)) || l.text.toLowerCase().includes(w)) : all; }, [all, q, dims]);
  const tree = useMemo(() => build(lines, rows), [lines, rows]);
  // at most 12 columns: the biggest by movement keep their own, the rest are added together
  const cols = useMemo(() => {
    if (!col) return null;
    const size = new Map<string, number>();
    for (const l of lines) size.set(l[col], (size.get(l[col]) ?? 0) + l.d + l.c);
    const by = [...size].sort((a, b) => b[1] - a[1]).map(([k]) => k), order = (x: string[]) => x.sort((a, b) => a.localeCompare(b, "ar", { numeric: true }));
    if (by.length <= MAXCOL) return order(by).map((k) => ({ k, label: k, has: (l: AnLine) => l[col] === k }));
    const keep = new Set(by.slice(0, MAXCOL - 1));
    return [...order([...keep]).map((k) => ({ k, label: k, has: (l: AnLine) => l[col] === k })), { k: "\u0000", label: L.other, has: (l: AnLine) => !keep.has(l[col]) }];
  }, [lines, col, L.other]);
  const shown: Node[] = [];
  const walk = (ns: Node[]) => ns.forEach((n) => { shown.push(n); if (open.has(n.key)) walk(n.kids); });
  walk(tree);
  const everyParent = () => { const s = new Set<string>(); const go = (ns: Node[]) => ns.forEach((n) => { if (n.kids.length) { s.add(n.key); go(n.kids); } }); go(tree); return s; };
  const flip = (k: string) => setOpen((o) => { const n = new Set(o); if (!n.delete(k)) n.add(k); return n; });
  const change = (r: Dim[]) => { setRows(r); setOpen(new Set()); setCell(null); };
  const move = (i: number, by: number) => { const r = [...rows]; [r[i], r[i + by]] = [r[i + by], r[i]]; change(r); };
  const groups = [...(cols ?? []), { k: "", label: L.total, has: null as null | ((l: AnLine) => boolean) }];
  const dim = (n: Node) => (n.label.length > 90 ? `${n.label.slice(0, 90)}…` : n.label);
  const cells = (ls: AnLine[], title: string, key: string) => groups.flatMap((g) => { const part = g.has ? ls.filter(g.has) : ls; return ms.map((m) => { const v = measure(part, m); return <td key={g.k + m} className={`e n ${m === "net" && v < 0 ? "neg" : ""}`}>{part.length ? <button type="button" onClick={() => setCell({ title: g.has ? `${title} · ${g.label}` : title, lines: part, key })}><bdi>{fmt(v)}</bdi></button> : ""}</td>; }); });

  const excelRows = (): Cell[][] => { const out: Cell[][] = []; const vals = (ls: AnLine[]) => groups.flatMap((g) => { const p = g.has ? ls.filter(g.has) : ls; return ms.map((m) => (p.length ? measure(p, m) : null)); }); const go = (ns: Node[]) => ns.forEach((n) => { out.push([`${"   ".repeat(n.depth)}${n.label}`, ...vals(n.lines)]); go(n.kids); }); go(tree); out.push([L.total, ...vals(lines)]); return out; };
  const head = [rows.map((r) => label[r]).join(" / "), ...groups.flatMap((g) => ms.map((m) => (cols ? `${g.label} · ${L[m]}` : L[m])))];
  const bars = tree.map((n) => ({ n, d: measure(n.lines, "debit"), c: measure(n.lines, "credit") })).sort((a, b) => b.d + b.c - a.d - a.c).slice(0, 15), top = Math.max(1, ...bars.flatMap((b) => [b.d, b.c]));

  return (
    <div className="fx-an">
      <section className="fx-pn pb-3">
        <h2>{L.dims}</h2>
        <h3>{L.rows}</h3>
        {rows.map((r, i) => (
          <div key={r} className="fx-dm"><span>{label[r]}</span>
            <button type="button" disabled={!i} onClick={() => move(i, -1)} aria-label={`${L.up}: ${label[r]}`} title={L.up}><span aria-hidden>↑</span></button>
            <button type="button" disabled={i === rows.length - 1} onClick={() => move(i, 1)} aria-label={`${L.down}: ${label[r]}`} title={L.down}><span aria-hidden>↓</span></button>
            <button type="button" disabled={rows.length === 1} onClick={() => change(rows.filter((x) => x !== r))} aria-label={`${L.remove}: ${label[r]}`} title={L.remove}><Icon name="close" /></button>
          </div>
        ))}
        <h3>{L.cols}</h3>
        <div className="px-3.5"><select className="w-full" value={col} aria-label={L.cols} onChange={(e) => { const v = e.target.value as Dim | ""; setCol(v); setCell(null); if (v && rows.includes(v) && rows.length > 1) change(rows.filter((x) => x !== v)); }}><option value="">{L.noCol}</option>{dims.filter(([d]) => d !== "entry" && !(rows.length === 1 && rows[0] === d)).map(([d, l]) => <option key={d} value={d}>{l}</option>)}</select></div>
        <h3>{L.avail}</h3>
        {dims.filter(([d]) => !rows.includes(d as Dim) && d !== col).map(([d, l]) => <div key={d} className="fx-dm"><span>{l}</span><button type="button" onClick={() => change([...rows, d as Dim])} aria-label={`${L.add}: ${l}`} title={L.add}><Icon name="plus" /></button></div>)}
        <h3>{L.measures}</h3>
        {(["debit", "credit", "net", "count"] as Measure[]).map((m) => <label key={m} className="fx-dm cursor-pointer"><input type="checkbox" className="me-2 h-[18px] w-[18px]" checked={ms.includes(m)} disabled={ms.length === 1 && ms[0] === m} onChange={() => setMs((["debit", "credit", "net", "count"] as Measure[]).filter((x) => (x === m ? !ms.includes(m) : ms.includes(x))))} /><span>{L[m]}</span></label>)}
      </section>

      <section className="fx-pn min-w-0">
        <div className="flex flex-wrap items-center gap-2 p-3 print:hidden">
          <div className="fx-seg !mb-0" role="group">{(["data", "chart"] as const).map((v) => <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)}>{L[v]}</button>)}</div>
          <input type="search" value={q} onChange={(e) => { setQ(e.target.value); setCell(null); }} placeholder={L.search} aria-label={L.search} className="min-w-0 flex-1" />
          {rows.length > 1 && view === "data" && <button type="button" className="fx-tb" onClick={() => setOpen(open.size ? new Set() : everyParent())}>{open.size ? L.fold : L.expand}</button>}
          <ExcelButton label={L.excel} name={name.replace(/[\\/?*[\]:]/g, " ")} head={head} rows={excelRows()} rtl={rtl} />
        </div>
        {!lines.length ? <p className="fx-none">{L.none}</p> : view === "chart" ? (
          <div className="px-4 pb-4">
            <p className="mut mb-3 text-sm">{L.chartFor} {label[rows[0]]} · {L.debitCredit}</p>
            <div className="grid gap-3">
              {bars.map(({ n, d, c }) => (
                <button key={n.key} type="button" className="grid gap-1 text-start" onClick={() => setCell({ title: n.label, lines: n.lines, key: n.key })}>
                  <span className="text-sm">{dim(n)}</span>
                  {([[d, "#5899da", L.debit], [c, "#e8743b", L.credit]] as const).map(([v, color, l]) => <span key={l} className="flex items-center gap-2 text-xs"><i style={{ width: `${(v / top) * 70}%`, height: 11, background: color, borderRadius: 2 }} /><span className="n">{fmt(v)}</span></span>)}
                </button>
              ))}
            </div>
            <div className="fx-lg"><span><i style={{ background: "#5899da" }} />{L.debit}</span><span><i style={{ background: "#e8743b" }} />{L.credit}</span></div>
          </div>
        ) : (
          <div className="fx-x max-h-[70vh] overflow-y-auto">
            <table className="fx-t fx-pv">
              <thead>
                {cols && <tr><th />{groups.map((g) => <th key={g.k} colSpan={ms.length} className="text-center">{g.label}</th>)}</tr>}
                <tr><th>{rows.map((r) => label[r]).join(" / ")}</th>{groups.flatMap((g) => ms.map((m) => <th key={g.k + m} className="e">{L[m]}</th>))}</tr>
              </thead>
              <tbody>
                <tr className="tot"><td>{L.total}</td>{cells(lines, L.total, "")}</tr>
                {shown.slice(0, 2000).map((n) => (
                  <tr key={n.key} data-on={cell?.key === n.key || undefined}>
                    <td style={{ paddingInlineStart: 10 + n.depth * 20 }}>{n.kids.length ? <button type="button" aria-expanded={open.has(n.key)} onClick={() => flip(n.key)}><i aria-hidden>{open.has(n.key) ? "−" : "+"}</i>{dim(n)}</button> : rows[n.depth] === "entry" ? <Link href={`/finance/journal?e=${n.lines[0].id}`}>{dim(n)}</Link> : dim(n)}</td>
                    {cells(n.lines, n.label, n.key)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {!!lines.length && !cell && <p className="mut p-3 text-sm">{L.pick}</p>}
        {cell && (
          <div className="border-t border-[var(--fl)] p-3">
            <div className="mb-2 flex items-center justify-between gap-3"><b className="text-sm">{L.entries}: {cell.title}</b><button type="button" className="fx-tb" onClick={() => setCell(null)}>{L.close}</button></div>
            <div className="fx-x max-h-[45vh] overflow-y-auto"><table className="fx-t"><thead><tr><th>#</th><th>{L.date}</th><th>{label.account}</th><th>{L.text}</th><th className="e">{L.debit}</th><th className="e">{L.credit}</th></tr></thead><tbody>
              {[...cell.lines].sort((a, b) => b.date.localeCompare(a.date) || b.no - a.no).slice(0, 200).map((l, i) => <tr key={i}><td><Link href={`/finance/journal?e=${l.id}`}>#{l.no}</Link></td><td><bdi>{l.date}</bdi></td><td>{l.account}</td><td>{l.text}</td><td className="e n">{l.d ? fmt(l.d / 1000) : ""}</td><td className="e n">{l.c ? fmt(l.c / 1000) : ""}</td></tr>)}
            </tbody></table></div>
            {cell.lines.length > 200 && <p className="mut mt-2 text-sm">{L.more}</p>}
          </div>
        )}
      </section>
    </div>
  );
}
