"use client";

import { useRef, useState, useTransition } from "react";
import Link from "next/link";
import { reconcileBank } from "@/app/(app)/finance/reconcile/actions";
import { matchStatement, openStatement, type StatementRow } from "@/lib/bank-statement";
import { parseNum } from "@/lib/num";
import { Icon } from "./Icon";

type Line = { line_id: string; entry_date: string; description: string; reference: string | null; debit: number; credit: number };
const cls = "h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-800 outline-none transition focus:border-brand focus:ring-4 focus:ring-brand/10";

/** Tick what appears on the bank statement; the difference has to reach zero before it can be saved. */
export function ReconcileForm({ account, today, last, months, lines, L }: {
  account: string;
  today: string;
  /** The account's latest reconciliation: this statement starts where it ended. */
  last: { date: string; balance: number } | null;
  months: { value: string; label: string }[];
  lines: Line[];
  L: Record<string, string>;
}) {
  const [date, setDate] = useState(today);
  const [opening, setOpening] = useState(last ? String(last.balance) : "");
  const [balance, setBalance] = useState("");
  const [note, setNote] = useState("");
  const [on, setOn] = useState<Set<string>>(new Set());
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const [read, setRead] = useState<{ total: number; missing: StatementRow[]; start: number | null } | null>(null);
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
    const all = await openStatement(file).catch(() => null);
    if (picker.current) picker.current.value = "";
    if (!all) return setError(L.unreadable);
    // days already covered by the last reconciliation are left out
    const rows = last ? all.filter((r) => r.date > last.date) : all;
    if (!rows.length) return setError(L.covered);
    const end = rows.at(-1)!;
    const start = rows[0].balance == null ? null : Math.round((rows[0].balance - rows[0].amount) * 1000) / 1000;
    const { ids, missing } = matchStatement(rows, lines);
    setOn(ids);
    // a line booked a few days after the statement's last day would not be listed, so the date moves only when nothing is lost
    setDate(lines.filter((l) => ids.has(l.line_id)).reduce((d, l) => (l.entry_date > d ? l.entry_date : d), end.date));
    if (end.balance != null) setBalance(String(end.balance));
    if (!last && start != null) setOpening(String(start));
    setRead({ total: rows.length, missing, start });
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
      <div className="mb-5 rounded-xl border border-dashed border-slate-300 p-4">
        <input ref={picker} type="file" accept=".csv,.xlsx" className="sr-only" id="statement" onChange={(e) => e.target.files?.[0] && load(e.target.files[0])} />
        <label htmlFor="statement" className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-brand hover:bg-brand-50"><Icon name="upload" className="h-4 w-4" /> {L.load}</label>
        <p className="mt-2 text-xs text-slate-500">{L.loadHint}</p>
        {read && (
          <div className="mt-3 text-sm">
            <p role="status" className="font-semibold text-slate-800">{L.found} <bdi className="num">{read.total - read.missing.length} / {read.total}</bdi></p>
            {shown.length > ticked.length && <p className="mt-1 text-slate-600">{L.unlisted} <bdi className="num font-semibold">{shown.length - ticked.length}</bdi></p>}
            {jump && <p role="alert" className="mt-2 rounded-lg bg-rose-50 px-3 py-2 text-rose-800">{L.jump} {fmt(read.start!)} ≠ {fmt(last!.balance)}</p>}
            {read.missing.length > 0 && (
              <>
                <p className="mt-2 text-amber-800">{L.missing}</p>
                <ul className="mt-2 max-h-72 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-amber-200 bg-amber-50/40">
                  {read.missing.map((r, i) => (
                    <li key={i} className="flex items-center gap-3 px-4 py-2.5">
                      <span className="min-w-0 flex-1"><span className="block truncate text-slate-800">{r.text || "—"}</span><bdi className="num text-xs text-slate-500">{r.date}</bdi></span>
                      <span className={`font-bold ${r.amount < 0 ? "text-rose-700" : "text-emerald-700"}`}>{fmt(r.amount)}</span>
                      <Link href={r.amount < 0 ? "/finance/expense" : "/finance/vouchers/receipt"} target="_blank" className="shrink-0 py-2 text-xs font-bold text-brand hover:underline">{r.amount < 0 ? L.addOut : L.addIn}</Link>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
        )}
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <label>
          <span className="mb-1.5 block text-[13px] font-medium text-slate-600">{L.month}</span>
          <select value={months.find((m) => m.value.slice(0, 7) === date.slice(0, 7))?.value ?? ""} onChange={(e) => setDate(e.target.value > today ? today : e.target.value)} className={cls}>
            {!months.some((m) => m.value.slice(0, 7) === date.slice(0, 7)) && <option value="">—</option>}
            {months.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
          </select>
        </label>
        <label><span className="mb-1.5 block text-[13px] font-medium text-slate-600">{L.date} *</span><input type="date" value={date} onChange={(e) => setDate(e.target.value || today)} className={cls} /></label>
        <label><span className="mb-1.5 block text-[13px] font-medium text-slate-600">{L.opening} *</span><input inputMode="text" dir="ltr" value={opening} readOnly={!!last} onChange={(e) => setOpening(e.target.value)} placeholder="0.000" className={`${cls} num font-semibold ${last ? "bg-slate-50" : ""}`} /></label>
        <label><span className="mb-1.5 block text-[13px] font-medium text-slate-600">{L.balance} *</span><input inputMode="text" dir="ltr" value={balance} onChange={(e) => setBalance(e.target.value)} placeholder="0.000" className={`${cls} num font-semibold`} /></label>
        <label className="col-span-2 md:col-span-4"><span className="mb-1.5 block text-[13px] font-medium text-slate-600">{L.note}</span><input value={note} onChange={(e) => setNote(e.target.value)} className={cls} /></label>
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
  );
}
