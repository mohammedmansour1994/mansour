"use client";

import { useRef, useState, useTransition } from "react";
import { reconcileBank } from "@/app/(app)/finance/reconcile/actions";
import { compareStatement, openStatement, statementPeriod, type Statement } from "@/lib/bank-statement";
import { parseNum } from "@/lib/num";
import { Icon } from "./Icon";
import { StatementReport, type Report, type ReportLabels } from "./StatementReport";

export type Line = { line_id: string; entry_id: string; entry_no: number; entry_date: string; description: string; reference: string | null; debit: number; credit: number };
const cls = "h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-800 outline-none transition focus:border-brand focus:ring-4 focus:ring-brand/10";

/** Tick what appears on the bank statement; the difference has to reach zero before it can be saved. */
export function ReconcileForm({ account, bank, others, today, last, months, lines, L, R }: {
  account: string;
  /** The account's name, for the report, and the numbers of the other accounts, to notice a statement that belongs to one of them. */
  bank: string;
  others: { number: string; name: string }[];
  today: string;
  /** The account's latest reconciliation: this statement starts where it ended. */
  last: { date: string; balance: number } | null;
  months: { value: string; label: string }[];
  lines: Line[];
  L: Record<string, string>;
  R: ReportLabels;
}) {
  const [date, setDate] = useState(today);
  const [opening, setOpening] = useState(last ? String(last.balance) : "");
  const [balance, setBalance] = useState("");
  const [note, setNote] = useState("");
  const [on, setOn] = useState<Set<string>>(new Set());
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const [read, setRead] = useState<(Report & { start: number | null }) | null>(null);
  const [file, setFile] = useState<Statement | null>(null);
  const [month, setMonth] = useState("");
  const [reading, setReading] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const shown = lines.filter((l) => l.entry_date <= date);
  const ticked = shown.filter((l) => on.has(l.line_id));
  const signed = (v: string) => (/^\s*[-−(]/.test(v) ? -1 : 1) * parseNum(v.replace(/[-−()]/g, ""));
  const target = signed(balance);
  const matched = Math.round((signed(opening) + ticked.reduce((s, l) => s + Number(l.debit) - Number(l.credit), 0)) * 1000) / 1000;
  const diff = Math.round((target - matched) * 1000) / 1000;
  const fmt = (n: number) => <bdi className="num">{n.toLocaleString("en-US", { minimumFractionDigits: 3, maximumFractionDigits: 3 })}</bdi>;
  const toggle = (id: string) => setOn((o) => { const n = new Set(o); if (!n.delete(id)) n.add(id); return n; });
  const ready = opening.trim() !== "" && balance.trim() !== "" && diff === 0;
  const jump = !!last && read?.start != null && read.start !== last.balance;

  async function load(file: File) {
    setError("");
    setRead(null);
    setFile(null);
    setReading(true);
    const st = await openStatement(file).catch(() => "unreadable" as const);
    setReading(false);
    if (picker.current) picker.current.value = "";
    if (typeof st === "string") return setError(L[st]);
    const own = bank.match(/\d{8,}/)?.[0];
    const other = own && !st.text.includes(own) ? others.find((o) => st.text.includes(o.number) && !st.rows.some((r) => r.text.includes(o.number))) : null;
    if (other) return setError(`${L.other} ${other.name}`);
    setFile(st);
    compare(st, month);
  }

  /** Matches the opened statement, or one month of it, with what is recorded. */
  function compare(st: Statement, month: string) {
    setError("");
    setRead(null);
    setOn(new Set());
    const { from, to } = statementPeriod(st.rows, month);
    const inMonth = st.rows.filter((r) => r.date >= from && r.date <= to);
    if (!inMonth.length) return setError(`${L.noMonth} ${st.rows[0].date} — ${st.rows.at(-1)!.date}`);
    // days already covered by the last reconciliation are left out
    const rows = last ? inMonth.filter((r) => r.date > last.date) : inMonth;
    if (!rows.length) return setError(L.covered);
    const since = last && last.date >= from ? rows[0].date : from;
    const end = rows.at(-1)!;
    const start = rows[0].balance == null ? null : Math.round((rows[0].balance - rows[0].amount) * 1000) / 1000;
    const { ids, matched: found, findings } = compareStatement(rows, lines, since, to);
    setOn(ids);
    // a line booked a few days after the statement's last day would not be listed, so the date moves only when nothing is lost
    setDate(lines.filter((l) => ids.has(l.line_id)).reduce((d, l) => (l.entry_date > d ? l.entry_date : d), end.date));
    if (end.balance != null) setBalance(String(end.balance));
    if (!last && start != null) setOpening(String(start));
    setRead({ from: since, to, rows, matched: found, findings, breaks: st.breaks.filter((r) => rows.includes(r)).length, older: lines.filter((l) => l.entry_date < since && !ids.has(l.line_id)).length, start });
  }

  function save() {
    setError("");
    start(async () => {
      const r = await reconcileBank({ account, date, opening, balance, note, lines: ticked.map((l) => l.line_id) });
      if (r?.error) setError(r.error);
    });
  }

  return (
    <div>
      {error && <div role="alert" className="mb-4 flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"><Icon name="bad" className="h-4 w-4 shrink-0" /> {error}</div>}
      <div className="mb-5 rounded-xl border border-dashed border-slate-300 p-4 print:hidden">
        <label className="mb-4 block max-w-xs">
          <span className="mb-1.5 block text-[13px] font-medium text-slate-600">{L.month}</span>
          <select value={month} onChange={(e) => { setMonth(e.target.value); if (file) compare(file, e.target.value); }} className={cls}>
            <option value="">{L.whole}</option>
            {months.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
          </select>
        </label>
        <input ref={picker} type="file" accept=".pdf,.xlsx,.xls,.csv,application/pdf" className="sr-only" id="statement" onChange={(e) => e.target.files?.[0] && load(e.target.files[0])} />
        <label htmlFor="statement" className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-brand hover:bg-brand-50"><Icon name="upload" className="h-4 w-4" /> {reading ? L.reading : L.load}</label>
        <p className="mt-2 text-xs text-slate-500">{L.loadHint}</p>
        {jump && <p role="alert" className="mt-2 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800">{L.jump} {fmt(read!.start!)} ≠ {fmt(last!.balance)}</p>}
      </div>
      {read && <StatementReport report={read} bank={bank} lines={lines} L={R} />}
      <div className={read ? "print:hidden" : ""}>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
        <label><span className="mb-1.5 block text-[13px] font-medium text-slate-600">{L.date} *</span><input type="date" value={date} onChange={(e) => setDate(e.target.value || today)} className={cls} /></label>
        <label><span className="mb-1.5 block text-[13px] font-medium text-slate-600">{L.opening} *</span><input inputMode="text" dir="ltr" value={opening} readOnly={!!last} onChange={(e) => setOpening(e.target.value)} placeholder="0.000" className={`${cls} num font-semibold ${last ? "bg-slate-50" : ""}`} /></label>
        <label><span className="mb-1.5 block text-[13px] font-medium text-slate-600">{L.balance} *</span><input inputMode="text" dir="ltr" value={balance} onChange={(e) => setBalance(e.target.value)} placeholder="0.000" className={`${cls} num font-semibold`} /></label>
        <label className="col-span-2 md:col-span-3"><span className="mb-1.5 block text-[13px] font-medium text-slate-600">{L.note}</span><input value={note} onChange={(e) => setNote(e.target.value)} className={cls} /></label>
      </div>
      <div className="mb-2 mt-5 flex items-center justify-between gap-3">
        <h3 className="text-sm font-semibold text-slate-800">{L.pick}</h3>
        {shown.length > 0 && (
          <button type="button" onClick={() => setOn(ticked.length === shown.length ? new Set() : new Set(shown.map((l) => l.line_id)))} className="rounded-lg px-3 py-2 text-xs font-bold text-brand hover:bg-brand-50">
            {ticked.length === shown.length ? L.none : L.all}
          </button>
        )}
      </div>
      <ul className="max-h-[28rem] divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200">
        {shown.map((l) => {
          const v = Number(l.debit) - Number(l.credit);
          return (
            <li key={l.line_id}>
              <label className={`flex cursor-pointer items-center gap-3 px-4 py-3 text-sm ${on.has(l.line_id) ? "bg-emerald-50" : "hover:bg-slate-50"}`}>
                <input type="checkbox" checked={on.has(l.line_id)} onChange={() => toggle(l.line_id)} className="h-5 w-5 shrink-0" />
                <span className="min-w-0 flex-1"><span className="block truncate text-slate-800">{l.description}</span><bdi className="num text-xs text-slate-500">{l.entry_date}{l.reference ? ` · ${l.reference}` : ""}</bdi></span>
                <span className={`font-bold ${v < 0 ? "text-rose-700" : "text-emerald-700"}`}>{fmt(v)}</span>
              </label>
            </li>
          );
        })}
        {!shown.length && <li className="p-6 text-center text-sm text-slate-500">{L.empty}</li>}
      </ul>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-4 rounded-xl bg-slate-50 p-4 text-sm">
        <span className="text-slate-600">{L.matched}: <b className="text-slate-900">{fmt(matched)}</b></span>
        <span className={ready ? "font-bold text-emerald-700" : "text-slate-600"}>{L.diff}: <b>{balance.trim() ? fmt(diff) : "—"}</b></span>
        <button type="button" disabled={!ready || pending} onClick={save} className="inline-flex h-11 items-center rounded-xl bg-brand px-6 text-sm font-semibold text-white transition hover:bg-brand-600 disabled:opacity-50">{pending ? L.saving : L.save}</button>
      </div>
      </div>
    </div>
  );
}
