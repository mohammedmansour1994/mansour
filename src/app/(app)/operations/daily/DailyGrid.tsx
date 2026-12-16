"use client";

import { useMemo, useState, type KeyboardEvent } from "react";
import { useFormStatus } from "react-dom";
import { saveDaily } from "../actions";
import { Icon } from "@/components/Icon";

export type GridRow = {
  id: string | null;
  employee_id: string;
  company_id: string;
  name: string;
  no: string;
  group: string;
  platform: "talabat" | "keeta" | "other";
  orders: number;
  hours: number;
  supervisor_id: string | null;
  cash_collected: number;
  notes: string;
};

type L = Record<"driver" | "group" | "platform" | "orders" | "hours" | "supervisor" | "cash" | "notes" | "save" | "saving" | "search" | "none" | "filled" | "tip" | "empty", string>;

const PCOLOR: Record<string, string> = { talabat: "#ff5a00", keeta: "#e0b400", other: "#64748b" };

function SaveButton({ l, count }: { l: L; count: number }) {
  const { pending } = useFormStatus();
  return (
    <button disabled={pending} className="bg-brand inline-flex h-11 items-center gap-2 rounded-xl px-6 text-sm font-bold text-white disabled:opacity-60">
      <Icon name="ok" className="h-4 w-4" /> {pending ? l.saving : `${l.save} (${count})`}
    </button>
  );
}

/** A spreadsheet-like grid for one day: one line per active driver. */
export function DailyGrid({
  rows: initial,
  date,
  back,
  canSave,
  supervisors,
  platforms,
  labels: l,
}: {
  rows: GridRow[];
  date: string;
  back: string;
  canSave: boolean;
  supervisors: { id: string; name: string }[];
  platforms: { value: string; label: string }[];
  labels: L;
}) {
  const [rows, setRows] = useState(initial);
  const [dirty, setDirty] = useState<Set<string>>(new Set());
  const [q, setQ] = useState("");
  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return s ? rows.filter((r) => `${r.name} ${r.no} ${r.group}`.toLowerCase().includes(s)) : rows;
  }, [rows, q]);

  const set = (id: string, patch: Partial<GridRow>) => {
    setRows((rs) => rs.map((r) => (r.employee_id === id ? { ...r, ...patch } : r)));
    setDirty((d) => new Set(d).add(id));
  };
  const toSave = rows.filter((r) => dirty.has(r.employee_id) && (r.id || r.orders || r.hours || r.cash_collected || r.notes));
  const filled = rows.filter((r) => r.orders || r.hours || r.cash_collected).length;
  const totals = rows.reduce((s, r) => ({ o: s.o + (r.orders || 0), h: s.h + (r.hours || 0), c: s.c + (r.cash_collected || 0) }), { o: 0, h: 0, c: 0 });

  // Enter moves down the same column, like a spreadsheet
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    const col = e.currentTarget.dataset.col;
    const row = Number(e.currentTarget.dataset.row);
    const next = document.querySelector<HTMLInputElement>(`input[data-col="${col}"][data-row="${row + 1}"]`);
    next?.focus();
    next?.select();
  };
  const cell = "h-9 w-full rounded-lg border border-slate-200 bg-white px-2 text-sm outline-none focus:border-brand";

  return (
    <form action={saveDaily} className="card overflow-hidden">
      <input type="hidden" name="date" value={date} />
      <input type="hidden" name="back" value={back} />
      <input type="hidden" name="rows" value={JSON.stringify(toSave)} />
      <div className="flex flex-wrap items-center gap-3 border-b border-slate-100 p-3 md:p-4">
        <div className="relative min-w-[200px] flex-1">
          <span className="pointer-events-none absolute inset-y-0 start-3 grid place-items-center text-slate-400"><Icon name="search" className="h-4 w-4" /></span>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={l.search} className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 ps-9 pe-3 text-sm outline-none focus:border-brand focus:bg-white" />
        </div>
        <span className="rounded-full bg-orange-50 px-3 py-1 text-xs font-semibold text-orange-700 ring-1 ring-orange-200">{filled} {l.filled}</span>
        <span className="hidden text-xs text-slate-500 md:inline">{l.tip}</span>
      </div>
      <div className="max-h-[65vh] overflow-auto">
        <table className="w-full min-w-[980px] text-sm">
          <thead className="sticky top-0 z-[1] bg-slate-50 text-xs text-slate-500">
            <tr>
              <th className="px-3 py-2.5 text-start font-semibold">{l.driver}</th>
              <th className="w-32 px-2 py-2.5 text-start font-semibold">{l.platform}</th>
              <th className="w-24 px-2 py-2.5 text-start font-semibold">{l.orders}</th>
              <th className="w-24 px-2 py-2.5 text-start font-semibold">{l.hours}</th>
              <th className="w-44 px-2 py-2.5 text-start font-semibold">{l.supervisor}</th>
              <th className="w-32 px-2 py-2.5 text-start font-semibold">{l.cash}</th>
              <th className="w-44 px-2 py-2.5 text-start font-semibold">{l.notes}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {shown.map((r, i) => {
              const on = r.orders || r.hours || r.cash_collected;
              return (
                <tr key={r.employee_id} className={dirty.has(r.employee_id) ? "bg-amber-50/50" : ""}>
                  <td className="px-3 py-1.5">
                    <div className="flex items-center gap-2">
                      <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: on ? "#059669" : "#cbd5e1" }} />
                      <div className="min-w-0 leading-tight">
                        <div className="truncate font-semibold text-slate-800">{r.name}</div>
                        <div className="truncate text-[11px] text-slate-400">{[r.no, r.group].filter(Boolean).join(" · ")}</div>
                      </div>
                    </div>
                  </td>
                  <td className="px-2 py-1.5">
                    <select
                      value={r.platform}
                      disabled={!canSave}
                      onChange={(e) => set(r.employee_id, { platform: e.target.value as GridRow["platform"] })}
                      className={`${cell} font-semibold`}
                      style={{ color: PCOLOR[r.platform] }}
                    >
                      {platforms.map((p) => (
                        <option key={p.value} value={p.value}>{p.label}</option>
                      ))}
                    </select>
                  </td>
                  <td className="px-2 py-1.5">
                    <input data-col="o" data-row={i} onKeyDown={onKey} disabled={!canSave} inputMode="numeric" defaultValue={r.orders || ""} placeholder="0" onChange={(e) => set(r.employee_id, { orders: Number(e.target.value.replace(/[^\d]/g, "")) || 0 })} className={`${cell} num`} />
                  </td>
                  <td className="px-2 py-1.5">
                    <input data-col="h" data-row={i} onKeyDown={onKey} disabled={!canSave} inputMode="decimal" defaultValue={r.hours || ""} placeholder="0" onChange={(e) => set(r.employee_id, { hours: Number(e.target.value.replace(/[^\d.]/g, "")) || 0 })} className={`${cell} num`} />
                  </td>
                  <td className="px-2 py-1.5">
                    <select value={r.supervisor_id ?? ""} disabled={!canSave} onChange={(e) => set(r.employee_id, { supervisor_id: e.target.value || null })} className={cell}>
                      <option value="">{l.none}</option>
                      {supervisors.map((s) => (
                        <option key={s.id} value={s.id}>{s.name}</option>
                      ))}
                    </select>
                  </td>
                  <td className="px-2 py-1.5">
                    <input data-col="c" data-row={i} onKeyDown={onKey} disabled={!canSave} inputMode="decimal" defaultValue={r.cash_collected || ""} placeholder="0.000" onChange={(e) => set(r.employee_id, { cash_collected: Number(e.target.value.replace(/[^\d.]/g, "")) || 0 })} className={`${cell} num`} />
                  </td>
                  <td className="px-2 py-1.5">
                    <input data-col="n" data-row={i} onKeyDown={onKey} disabled={!canSave} defaultValue={r.notes} onChange={(e) => set(r.employee_id, { notes: e.target.value })} className={cell} />
                  </td>
                </tr>
              );
            })}
          </tbody>
          <tfoot className="sticky bottom-0 bg-slate-50 text-sm font-bold text-slate-800">
            <tr>
              <td className="px-3 py-2.5">{rows.length}</td>
              <td />
              <td className="num px-3 py-2.5">{totals.o.toLocaleString()}</td>
              <td className="num px-3 py-2.5">{totals.h.toLocaleString()}</td>
              <td />
              <td className="num px-3 py-2.5">{totals.c.toLocaleString(undefined, { maximumFractionDigits: 3 })}</td>
              <td />
            </tr>
          </tfoot>
        </table>
        {rows.length === 0 && <p className="p-10 text-center text-sm text-slate-500">{l.empty}</p>}
      </div>
      {canSave && (
        <div className="flex items-center justify-end gap-3 border-t border-slate-100 p-4 print:hidden">
          <SaveButton l={l} count={toSave.length} />
        </div>
      )}
    </form>
  );
}
