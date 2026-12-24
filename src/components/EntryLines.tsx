"use client";

import { useState } from "react";
import { parseNum } from "@/lib/num";
import { Icon } from "./Icon";
import { inputCls } from "./form";

type Opt = { value: string; label: string };
export type EntryLine = { id?: string; account: string; side: "d" | "c"; amount: string; employee: string; party: string; cc: string; text: string };
type Labels = Record<"debit" | "credit" | "account" | "amount" | "employee" | "party" | "cc" | "note" | "side" | "add" | "remove" | "total" | "diff" | "balanced" | "choose" | "more", string>;

/** The lines of an entry being corrected. An entry of two lines has one amount: changing one side changes the other. */
export function EntryLines({ initial, accounts, employees, parties, costCenters, needs, labels: t }: {
  initial: EntryLine[]; accounts: { label: string; list: Opt[] }[]; employees: Opt[]; parties: Opt[]; costCenters: Opt[]; needs: Record<string, "employee" | "party">; labels: Labels;
}) {
  const [rows, setRows] = useState(initial.map((l, i) => ({ ...l, key: i })));
  const set = (key: number, patch: Partial<EntryLine>) =>
    setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : "amount" in patch && rs.length === 2 ? { ...r, amount: patch.amount! } : r)));
  const sum = (side: "d" | "c") => rows.reduce((a, r) => a + (r.side === side ? parseNum(r.amount) : 0), 0);
  const d = sum("d"), c = sum("c"), diff = Math.round((d - c) * 1000) / 1000;
  const list = (opts: Opt[]) => opts.map((o) => <option key={o.value} value={o.value}>{o.label}</option>);

  return (
    <div className="space-y-4">
      <input type="hidden" name="lines" value={JSON.stringify(rows.map((r) => ({ id: r.id, account: r.account, side: r.side, amount: parseNum(r.amount), employee: r.employee, party: r.party, cc: r.cc, text: r.text })))} />
      {rows.map((r) => {
        const need = needs[r.account];
        const person = (
          <label className="block text-xs text-slate-500">{t.employee}
            <select value={r.employee} required={need === "employee"} onChange={(e) => set(r.key, { employee: e.target.value })} className={`${inputCls} mt-1`}><option value="">—</option>{list(employees)}</select>
          </label>
        );
        const party = (
          <label className="block text-xs text-slate-500">{t.party}
            <select value={r.party} required={need === "party"} onChange={(e) => set(r.key, { party: e.target.value })} className={`${inputCls} mt-1`}><option value="">—</option>{list(parties)}</select>
          </label>
        );
        return (
          <div key={r.key} className="rounded-2xl border border-slate-200 p-4" data-line>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-[1fr_8rem_10rem]">
              <label className="col-span-2 block text-xs text-slate-500 md:col-span-1">{t.account}
                <select value={r.account} required onChange={(e) => set(r.key, { account: e.target.value })} className={`${inputCls} mt-1`}>
                  <option value="">{t.choose}</option>
                  {accounts.map((g) => <optgroup key={g.label} label={g.label}>{list(g.list)}</optgroup>)}
                </select>
              </label>
              <label className="block text-xs text-slate-500">{t.side}
                <select value={r.side} onChange={(e) => set(r.key, { side: e.target.value as "d" | "c" })} className={`${inputCls} mt-1`}>
                  <option value="d">{t.debit}</option><option value="c">{t.credit}</option>
                </select>
              </label>
              <label className="block text-xs text-slate-500">{t.amount}
                <input value={r.amount} required inputMode="decimal" onChange={(e) => set(r.key, { amount: e.target.value })} className={`${inputCls} num mt-1 font-semibold`} />
              </label>
            </div>
            {need && <div className="mt-3">{need === "employee" ? person : party}</div>}
            <details className="mt-3">
              <summary className="cursor-pointer text-xs font-semibold text-brand">{t.more}</summary>
              <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
                <label className="block text-xs text-slate-500 md:col-span-2">{t.note}
                  <input value={r.text} onChange={(e) => set(r.key, { text: e.target.value })} className={`${inputCls} mt-1`} />
                </label>
                {need !== "employee" && person}
                {need !== "party" && party}
                <label className="block text-xs text-slate-500">{t.cc}
                  <select value={r.cc} onChange={(e) => set(r.key, { cc: e.target.value })} className={`${inputCls} mt-1`}><option value="">—</option>{list(costCenters)}</select>
                </label>
              </div>
            </details>
            {rows.length > 2 && (
              <button type="button" onClick={() => setRows((rs) => rs.filter((x) => x.key !== r.key))} className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-rose-700">
                <Icon name="close" className="h-3.5 w-3.5" /> {t.remove}
              </button>
            )}
          </div>
        );
      })}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button type="button" onClick={() => setRows((rs) => [...rs, { key: Math.max(...rs.map((x) => x.key)) + 1, account: "", side: diff > 0 ? "c" : "d", amount: diff ? String(Math.abs(diff)) : "", employee: "", party: "", cc: "", text: "" }])}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand"><Icon name="plus" className="h-4 w-4" /> {t.add}</button>
        <span className="text-sm text-slate-600">
          {t.total} <b className="num">{d.toFixed(3)}</b>{" · "}
          {diff ? <b className="text-rose-700">{t.diff} <span className="num">{Math.abs(diff).toFixed(3)}</span></b> : <b className="text-emerald-700">{t.balanced}</b>}
        </span>
      </div>
    </div>
  );
}
