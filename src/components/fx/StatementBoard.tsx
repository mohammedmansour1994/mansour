"use client";

import Link from "next/link";
import { Fragment, useRef, useState, useTransition } from "react";
import { addComment, removeComment } from "@/app/(app)/finance/statements/actions";
import type { FsRow } from "@/lib/fx";
import { Icon } from "../Icon";

export type Note = { id: string; row: string; body: string; critical: boolean; by: string; at: string; own: boolean };
type Labels = Record<"comments" | "insights" | "info" | "excel" | "full" | "print" | "all" | "add" | "save" | "critical" | "del" | "pick" | "none" | "group" | "close" | "ledger" | "up" | "down" | "sum" | "expand" | "fold" | "empty" | "write" | "help", string>;

const fmt = (n: number) => (Math.abs(n) < 0.0005 ? "0" : n.toLocaleString("en-US", { maximumFractionDigits: 3 }));
const pct = (a: number, b: number) => (Math.abs(b) < 0.0005 ? null : ((a - b) / Math.abs(b)) * 100);

/** A statement with comparison columns, lines that open, comments on figures, and a waterfall beside it. */
export function StatementBoard({ rows, notes, insights, flow, budget, rtl, name, context, range, colour, chart, head, L }: {
  rows: FsRow[]; notes: Note[]; insights: { title: string; text: string }[]; flow: boolean; budget: boolean; rtl: boolean; name: string;
  /** Where comments are kept; none when several companies are shown together. */
  context: { statement: string; period: string } | null;
  range: { from: string; to: string }; colour: boolean; chart: boolean; head: string[]; L: Labels;
}) {
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [side, setSide] = useState<"comments" | "insights" | "info" | null>(null);
  const [cell, setCell] = useState<string | null>(null);
  const [say, setSay] = useState<number | null>(0);
  const [error, setError] = useState("");
  const [text, setText] = useState("");
  const [busy, start] = useTransition();
  const box = useRef<HTMLDivElement>(null);
  const parents = new Set(rows.map((r) => r.p).filter(Boolean) as string[]);
  const byKey = new Map(rows.map((r) => [r.k, r]));
  const visible = rows.filter((r) => { for (let p = r.p; p; p = byKey.get(p)?.p) if (!open.has(p)) return false; return true; });
  const flip = (k: string) => setOpen((o) => { const n = new Set(o); if (!n.delete(k)) n.add(k); return n; });
  const noted = new Set(notes.map((n) => n.row));
  const pick = (k: string) => { setCell(k); setSide("comments"); setError(""); };
  const on = cell ? byKey.get(cell) : null, shown = cell ? notes.filter((n) => n.row === cell) : notes;
  const act = (f: () => Promise<{ error?: string }>, after?: () => void) => start(async () => { setError(""); const r = await f(); if (r.error) setError(r.error); else after?.(); });

  async function excel() {
    const { default: ExcelJS } = await import("exceljs");
    const wb = new ExcelJS.Workbook(), ws = wb.addWorksheet(name.replace(/[\\/?*[\]:]/g, " ").slice(0, 31), { views: [{ state: "frozen", ySplit: 1, rightToLeft: rtl }] });
    ws.addRow(head).font = { bold: true };
    for (const r of rows) { const x = ws.addRow([`${"   ".repeat(r.d)}${r.code ? `${r.code} ` : ""}${r.label}`, r.a, r.b, r.a - r.b, pct(r.a, r.b) === null ? null : pct(r.a, r.b)! / 100]); if (r.kind !== "line") x.font = { bold: true }; }
    [44, 20, 20, 18, 11].forEach((w, i) => { ws.getColumn(i + 1).width = w; if (i) ws.getColumn(i + 1).numFmt = i === 4 ? "0.0%" : "#,##0.###"; });
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([await wb.xlsx.writeBuffer()], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" })); a.download = `${name}.xlsx`; a.click(); URL.revokeObjectURL(a.href);
  }

  const rail: [string, string, () => void, boolean][] = [
    ["chat", L.comments, () => { setCell(null); setSide(side === "comments" ? null : "comments"); }, side === "comments"],
    ["sparkle", L.insights, () => setSide(side === "insights" ? null : "insights"), side === "insights"],
    ["helpc", L.info, () => setSide(side === "info" ? null : "info"), side === "info"],
    ["download", L.excel, () => void excel(), false],
    ["print", L.print, () => window.print(), false],
    ["presentation", L.full, () => { if (document.fullscreenElement) void document.exitFullscreen(); else void box.current?.closest(".fx")?.requestFullscreen?.(); }, false],
  ];

  const table = (
    <section className="fx-pn">
      <div className="flex justify-between px-3 pt-2 print:hidden"><button type="button" className="fx-tb" onClick={() => setOpen(open.size ? new Set() : parents)}><Icon name={open.size ? (rtl ? "left" : "right") : "down"} /> {open.size ? L.fold : L.expand}</button></div>
      <div className="fx-x">
        <table className="fx-t">
          <thead><tr className="hd">{head.map((h, i) => <th key={i} className={i === 2 ? (budget ? "bg" : "py") : ""}>{h}</th>)}</tr></thead>
          <tbody>
            {visible.map((r) => {
              const d = r.a - r.b, p = pct(r.a, r.b), tint = colour && r.good && Math.abs(d) >= 0.0005 ? (d > 0 ? "up" : "dn") : "", kids = parents.has(r.k);
              const td = (v: string, cls = "", first = false) => <td className={`e ${cls} ${first && noted.has(r.k) ? "has-c" : ""} ${first && cell === r.k ? "on" : ""}`}><button type="button" onClick={() => pick(r.k)}><bdi className="n">{v}</bdi></button></td>;
              return (
                <tr key={r.k} className={r.kind}>
                  <td style={{ paddingInlineStart: 10 + r.d * 20 }}>
                    {kids ? <button type="button" aria-expanded={open.has(r.k)} onClick={() => flip(r.k)}><Icon name={open.has(r.k) ? "down" : rtl ? "left" : "right"} /><span>{r.label}</span></button>
                      : r.acc ? <Link href={`/finance/reports/ledger?account=${r.acc}&from=${range.from}&to=${range.to}`} title={L.ledger}>{r.label}</Link> : r.label}
                  </td>
                  {td(fmt(r.a), "", true)}{td(fmt(r.b))}{td(fmt(d), tint)}{td(p === null ? "—" : `${p.toFixed(1)}%`)}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {!rows.some((r) => r.a || r.b) && <p className="fx-none">{L.empty}</p>}
    </section>
  );

  return (
    <div className={`fx-fs ${side ? "has" : ""}`} ref={box}>
      {flow && chart ? <div className="fx-two">{table}<Waterfall rows={rows.filter((r) => r.d === 0)} L={L} /></div> : table}
      {side && (
        <aside className="fx-side">
          <h2>{side === "comments" ? L.comments : side === "insights" ? L.insights : L.info}<button type="button" className="fx-tb" onClick={() => { setSide(null); setCell(null); }} aria-label={L.close}>×</button></h2>
          {side === "info" && <p className="text-sm leading-7">{L.help}</p>}
          {side === "insights" && <div className="ins">{insights.map((x, i) => <Fragment key={x.title}><button type="button" aria-expanded={say === i} onClick={() => setSay(say === i ? null : i)}>{x.title}</button>{say === i && <p>{x.text}</p>}</Fragment>)}</div>}
          {side === "comments" && (!context ? <p className="mut text-sm">{L.group}</p> : (
            <>
              {on ? (
                <form onSubmit={(e) => { e.preventDefault(); const critical = new FormData(e.currentTarget).get("critical") === "on"; act(() => addComment({ ...context, row: on.k, body: text, critical }), () => setText("")); }}>
                  <p className="mb-2 text-sm font-semibold">{on.label}: <bdi className="n">{fmt(on.a)}</bdi></p>
                  <textarea value={text} onChange={(e) => setText(e.target.value)} maxLength={1000} required aria-label={L.write} placeholder={L.write} />
                  <div className="mt-2 flex items-center justify-between gap-2"><label className="flex min-h-9 items-center gap-2 text-sm"><input type="checkbox" name="critical" className="h-[18px] w-[18px]" /> {L.critical}</label><button className="fx-go" disabled={busy}>{L.save}</button></div>
                  <button type="button" className="fx-tb mt-1" onClick={() => setCell(null)}>{L.all} ({notes.length})</button>
                </form>
              ) : <p className="mut text-sm">{L.pick}</p>}
              {error && <p role="alert" className="neg mt-2 text-sm">{error}</p>}
              {shown.map((n) => (
                <div key={n.id} className="fx-cm">
                  {!cell && <b>{byKey.get(n.row)?.label}</b>}
                  {n.critical && <div><span className="fx-crit">{L.critical}</span></div>}
                  <p className="whitespace-pre-wrap">{n.body}</p>
                  <small>{n.by} · <bdi>{n.at}</bdi></small>
                  {n.own && <button type="button" disabled={busy} onClick={() => act(() => removeComment(n.id))}>{L.del}</button>}
                </div>
              ))}
              {!shown.length && <p className="fx-none">{L.none}</p>}
            </>
          ))}
        </aside>
      )}
      <div className="fx-rail">{rail.map(([icon, label, go, active]) => <button key={icon} type="button" onClick={go} aria-label={label} title={label} aria-pressed={active}><Icon name={icon === "presentation" ? "board" : icon} /></button>)}</div>
    </div>
  );
}

/** From the first line to the result: every step starts where the one before it ended. */
function Waterfall({ rows, L }: { rows: FsRow[]; L: Labels }) {
  const steps: { r: FsRow; from: number; to: number }[] = [];
  let at = 0;
  for (const r of rows) { if (r.kind === "line") { steps.push({ r, from: at, to: at + r.a }); at += r.a; } else { steps.push({ r, from: 0, to: r.a }); at = r.a; } }
  const hi = Math.max(0, ...steps.flatMap((s) => [s.from, s.to])), lo = Math.min(0, ...steps.flatMap((s) => [s.from, s.to])), span = hi - lo || 1, x = (v: number) => ((v - lo) / span) * 78;
  const color = (r: FsRow) => (r.kind === "line" ? (r.a >= 0 ? "#2b8a3e" : "#d9342b") : "var(--ft)");
  return (
    <section className="fx-pn p-4">
      <div className="fx-wf">
        {steps.map(({ r, from, to }) => { const l = x(Math.min(from, to)), w = Math.abs(x(to) - x(from)); return <div key={r.k} className={r.kind === "line" ? "" : "s"}><span>{r.label}</span><u><i style={{ left: `${l}%`, width: `${w}%`, background: color(r) }} /><b className="n" style={{ left: `calc(${l + w}% + 7px)` }}>{fmt(r.a)}</b></u></div>; })}
      </div>
      <div className="fx-lg"><span><i style={{ background: "#2b8a3e" }} />{L.up}</span><span><i style={{ background: "#d9342b" }} />{L.down}</span><span><i style={{ background: "var(--ft)" }} />{L.sum}</span></div>
    </section>
  );
}
