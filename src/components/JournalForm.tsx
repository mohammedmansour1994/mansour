"use client";

import { useState } from "react";
import { Icon } from "./Icon";

type Opt = { value: string; label: string };
type Line = { k: number; account: string; debit: string; credit: string; desc: string; employee: string; vehicle: string; cc: string };

const cell = "h-10 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/10";
const num = (s: string) => {
  const v = Number(s.replace(/,/g, ""));
  return Number.isFinite(v) ? v : 0;
};

/** Dynamic journal lines with a live debit/credit balance check. Submits plain arrays to the server action. */
export function JournalLines({
  accounts,
  employees,
  vehicles,
  costCenters,
  labels,
  locale,
}: {
  accounts: Opt[];
  employees: Opt[];
  vehicles: Opt[];
  costCenters: Opt[];
  labels: Record<string, string>;
  locale: string;
}) {
  const blank = (k: number): Line => ({ k, account: "", debit: "", credit: "", desc: "", employee: "", vehicle: "", cc: "" });
  const [lines, setLines] = useState<Line[]>([blank(1), blank(2)]);
  const [next, setNext] = useState(3);
  const [dims, setDims] = useState(false);

  const set = (k: number, patch: Partial<Line>) => setLines((ls) => ls.map((l) => (l.k === k ? { ...l, ...patch } : l)));
  const d = lines.reduce((s, l) => s + num(l.debit), 0);
  const c = lines.reduce((s, l) => s + num(l.credit), 0);
  const diff = Math.round((d - c) * 1000) / 1000;
  const fmt = (v: number) => v.toLocaleString(locale, { minimumFractionDigits: 3, maximumFractionDigits: 3 });

  return (
    <div>
      <div className="mb-3 flex items-center justify-between">
        <label className="flex items-center gap-2 text-sm text-slate-600">
          <input type="checkbox" checked={dims} onChange={(e) => setDims(e.target.checked)} className="h-4 w-4 accent-brand" />
          {labels.dims}
        </label>
      </div>
      <div className="overflow-x-auto rounded-xl border border-slate-200">
        <table className="w-full min-w-[760px] text-sm">
          <thead className="bg-slate-50 text-xs text-slate-500">
            <tr>
              <th className="w-8 px-2 py-2.5">#</th>
              <th className="px-2 py-2.5 text-start">{labels.account}</th>
              <th className="w-36 px-2 py-2.5 text-start">{labels.debit}</th>
              <th className="w-36 px-2 py-2.5 text-start">{labels.credit}</th>
              <th className="px-2 py-2.5 text-start">{labels.desc}</th>
              <th className="w-10" />
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {lines.map((l, i) => (
              <tr key={l.k} className="align-top">
                <td className="px-2 py-2 text-center text-slate-400 num">{i + 1}</td>
                <td className="px-2 py-2">
                  <select name="line_account" value={l.account} onChange={(e) => set(l.k, { account: e.target.value })} className={cell}>
                    <option value="">{labels.choose}</option>
                    {accounts.map((a) => (
                      <option key={a.value} value={a.value}>{a.label}</option>
                    ))}
                  </select>
                  {dims && (
                    <div className="mt-1.5 grid grid-cols-3 gap-1.5">
                      <select name="line_cc" value={l.cc} onChange={(e) => set(l.k, { cc: e.target.value })} className={`${cell} h-8 text-xs`}>
                        <option value="">{labels.cc}</option>
                        {costCenters.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                      </select>
                      <select name="line_employee" value={l.employee} onChange={(e) => set(l.k, { employee: e.target.value })} className={`${cell} h-8 text-xs`}>
                        <option value="">{labels.employee}</option>
                        {employees.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                      </select>
                      <select name="line_vehicle" value={l.vehicle} onChange={(e) => set(l.k, { vehicle: e.target.value })} className={`${cell} h-8 text-xs`}>
                        <option value="">{labels.vehicle}</option>
                        {vehicles.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                      </select>
                    </div>
                  )}
                  {!dims && (
                    <>
                      <input type="hidden" name="line_cc" value={l.cc} />
                      <input type="hidden" name="line_employee" value={l.employee} />
                      <input type="hidden" name="line_vehicle" value={l.vehicle} />
                    </>
                  )}
                </td>
                <td className="px-2 py-2">
                  <input
                    name="line_debit"
                    inputMode="decimal"
                    value={l.debit}
                    onChange={(e) => set(l.k, { debit: e.target.value, credit: e.target.value ? "" : l.credit })}
                    className={`${cell} num`}
                    placeholder="0.000"
                  />
                </td>
                <td className="px-2 py-2">
                  <input
                    name="line_credit"
                    inputMode="decimal"
                    value={l.credit}
                    onChange={(e) => set(l.k, { credit: e.target.value, debit: e.target.value ? "" : l.debit })}
                    className={`${cell} num`}
                    placeholder="0.000"
                  />
                </td>
                <td className="px-2 py-2">
                  <input name="line_desc" value={l.desc} onChange={(e) => set(l.k, { desc: e.target.value })} className={cell} />
                </td>
                <td className="px-1 py-2">
                  {lines.length > 2 && (
                    <button
                      type="button"
                      onClick={() => setLines((ls) => ls.filter((x) => x.k !== l.k))}
                      className="grid h-10 w-8 place-items-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      aria-label={labels.remove}
                    >
                      <Icon name="close" className="h-4 w-4" />
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot className="bg-slate-50/80 text-sm font-semibold">
            <tr>
              <td />
              <td className="px-2 py-3">
                <button
                  type="button"
                  onClick={() => {
                    setLines((ls) => [...ls, blank(next)]);
                    setNext((n) => n + 1);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-brand hover:bg-indigo-50"
                >
                  <Icon name="plus" className="h-4 w-4" /> {labels.add}
                </button>
              </td>
              <td className="num px-3 py-3">{fmt(d)}</td>
              <td className="num px-3 py-3">{fmt(c)}</td>
              <td colSpan={2} className="px-3 py-3">
                {diff === 0 && d > 0 ? (
                  <span className="inline-flex items-center gap-1.5 text-emerald-700">
                    <Icon name="ok" className="h-4 w-4" /> {labels.balanced}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 text-coral">
                    <Icon name="bad" className="h-4 w-4" /> {labels.diff} <span className="num">{fmt(Math.abs(diff))}</span>
                  </span>
                )}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
}
