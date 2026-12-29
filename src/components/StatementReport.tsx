"use client";

import Link from "next/link";
import type { Finding, StatementRow } from "@/lib/bank-statement";
import { ExcelButton, type Cell } from "./ExcelButton";
import { Icon } from "./Icon";
import { PrintButton } from "./PrintButton";
import type { Line } from "./ReconcileForm";

export type Report = { from: string; to: string; rows: StatementRow[]; matched: number; findings: Finding<Line>[]; breaks: number; older: number };
export type ReportLabels = Record<
  "title" | "ok" | "notes" | "matched" | "bank" | "books" | "diff" | "in" | "out" | "net" | "breaks" | "older" | "open" | "addOut" | "addIn" | "again" | "excel" | "pdf" | "type" | "dateCol" | "text" | "entry" | Finding<Line>["kind"],
  string
> & { rtl: boolean };

const ORDER: Finding<Line>["kind"][] = ["amount", "side", "date", "double", "missing", "extra"];
const val = (l: Line) => Math.round((Number(l.debit) - Number(l.credit)) * 1000) / 1000;
const round = (n: number) => Math.round(n * 1000) / 1000;
const fmt = (n: number) => <bdi dir="ltr" className="num">{n.toLocaleString("en-US", { minimumFractionDigits: 3, maximumFractionDigits: 3 })}</bdi>;

/** What the bank statement says against what is recorded: a verdict, the totals side by side, and each difference with where to fix it. */
export function StatementReport({ report: r, bank, lines, L }: { report: Report; bank: string; lines: Line[]; L: ReportLabels }) {
  const { from, to } = r;
  const inside = lines.filter((l) => l.entry_date >= from && l.entry_date <= to).map(val);
  const sum = (list: number[], sign: 1 | -1) => round(list.reduce((s, n) => s + (Math.sign(n) === sign ? n : 0), 0));
  const amounts = r.rows.map((x) => x.amount);
  const totals = ([["in", 1], ["out", -1]] as const).map(([k, s]) => ({ label: L[k], bank: sum(amounts, s), books: sum(inside, s) }));
  totals.push({ label: L.net, bank: round(totals[0].bank + totals[1].bank), books: round(totals[0].books + totals[1].books) });
  const clean = !r.findings.length && !r.breaks;
  const cells: Cell[][] = ORDER.flatMap((k) => r.findings.filter((f) => f.kind === k)).map((f) => {
    const row = "row" in f ? f.row : null, line = "line" in f ? f.line : null;
    return [L[f.kind], row?.date ?? null, row?.text ?? null, row?.amount ?? null, line ? `#${line.entry_no}` : null, line?.entry_date ?? null, line?.description ?? null, line ? val(line) : null];
  });
  const at = (date: string, text: string, amount: number, who?: string) => (
    <div className="min-w-0 flex-1 basis-52">
      {who && <span className="text-xs font-semibold text-slate-500">{who}</span>}
      <span className="flex items-baseline justify-between gap-3">
        <bdi className="num text-xs text-slate-500">{date}</bdi>
        <b className={amount < 0 ? "text-rose-700" : "text-emerald-700"}>{fmt(amount)}</b>
      </span>
      <span className="block break-words text-xs text-slate-700">{text || "—"}</span>
    </div>
  );

  return (
    <div className="mb-5 rounded-2xl border border-slate-200" id="match-report">
      <div className={`rounded-t-2xl p-4 ${clean ? "bg-emerald-50" : "bg-amber-50"}`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-700">{L.title} · <bdi>{bank}</bdi> · <bdi className="num">{from}</bdi> — <bdi className="num">{to}</bdi></h3>
            <p role="status" className={`mt-1 flex items-center gap-2 text-lg font-bold ${clean ? "text-emerald-800" : "text-amber-900"}`}>
              <Icon name={clean ? "ok" : "bad"} className="h-5 w-5 shrink-0" />
              {clean ? L.ok : <span><bdi className="num">{r.findings.length + r.breaks}</bdi> {L.notes}</span>}
            </p>
            <p className="mt-1 text-sm text-slate-600"><bdi className="num">{r.matched}</bdi> {L.matched} <bdi className="num">{r.rows.length}</bdi></p>
          </div>
          <div className="flex flex-wrap gap-2 print:hidden">
            <ExcelButton label={L.excel} name={`bank-match-${to}`} rtl={L.rtl} rows={cells}
              head={[L.type, `${L.dateCol} (${L.bank})`, `${L.text} (${L.bank})`, L.bank, L.entry, `${L.dateCol} (${L.books})`, `${L.text} (${L.books})`, L.books]} />
            <PrintButton label={L.pdf} />
          </div>
        </div>
      </div>
      <table className="w-full min-w-0! text-sm">
        <thead className="text-xs text-slate-500"><tr><th /><th className="px-2 py-2 sm:px-3 text-end">{L.bank}</th><th className="px-2 py-2 sm:px-3 text-end">{L.books}</th><th className="px-2 py-2 sm:px-3 text-end">{L.diff}</th></tr></thead>
        <tbody className="divide-y divide-slate-100">
          {totals.map((x) => (
            <tr key={x.label}>
              <th className="px-2 py-2 sm:px-3 text-start font-medium text-slate-600">{x.label}</th>
              <td className="px-2 py-2 sm:px-3 text-end">{fmt(x.bank)}</td><td className="px-2 py-2 sm:px-3 text-end">{fmt(x.books)}</td>
              <td className={`px-2 py-2 sm:px-3 text-end font-bold ${round(x.bank - x.books) ? "text-rose-700" : "text-emerald-700"}`}>{fmt(round(x.bank - x.books))}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="space-y-4 p-4">
        {r.breaks > 0 && <p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-800">{L.breaks} <bdi className="num font-bold">{r.breaks}</bdi></p>}
        {ORDER.map((k) => {
          const list = r.findings.filter((f) => f.kind === k);
          if (!list.length) return null;
          return (
            <section key={k}>
              <h4 className="mb-2 text-sm font-bold text-slate-900">{L[k]} <span className="num text-slate-500">({list.length})</span></h4>
              <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                {list.map((f, i) => (
                  <li key={i} className="flex flex-wrap items-end gap-x-5 gap-y-2 px-4 py-3">
                    {"row" in f && at(f.row.date, f.row.text, f.row.amount, "line" in f ? L.bank : undefined)}
                    {"line" in f && at(f.line.entry_date, `#${f.line.entry_no} · ${f.line.description}`, val(f.line), "row" in f ? L.books : undefined)}
                    <Link target="_blank" className="shrink-0 py-1 text-xs font-bold text-brand hover:underline print:hidden"
                      href={"line" in f ? `/finance/journal/${f.line.entry_id}` : f.row.amount < 0 ? "/finance/expense" : "/finance/vouchers/receipt"}>
                      {"line" in f ? L.open : f.row.amount < 0 ? L.addOut : L.addIn}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
        {r.older > 0 && <p className="text-sm text-slate-600">{L.older} <bdi className="num font-semibold">{r.older}</bdi></p>}
        {!clean && <p className="text-xs text-slate-500 print:hidden">{L.again}</p>}
      </div>
    </div>
  );
}
