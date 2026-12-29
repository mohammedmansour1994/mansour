"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";
import { saveContract } from "@/app/(app)/finance/spend-actions";
import { btnCls, inputCls } from "@/lib/form-classes";
import type { ContractItem } from "@/lib/invoices";
import { Icon } from "./Icon";

function Save({ label, busy }: { label: string; busy: string }) {
  const { pending } = useFormStatus();
  return <button disabled={pending} className={btnCls}>{pending ? busy : label}</button>;
}

/** The items and prices agreed with a customer or a supplier. A new invoice starts from them. */
export function ContractItems({ id, items, L }: { id: string; items: ContractItem[]; L: Record<"item" | "price" | "qty" | "qtyHint" | "add" | "remove" | "save" | "saving", string> }) {
  const [rows, setRows] = useState((items.length ? items : [{ d: "", q: null, p: 0 }]).map((x, k) => ({ k, d: x.d, q: x.q == null ? "" : String(x.q), p: x.p ? String(x.p) : "" })));
  const set = (k: number, p: Partial<(typeof rows)[number]>) => setRows((all) => all.map((r) => (r.k === k ? { ...r, ...p } : r)));
  return (
    <form action={saveContract}>
      <input type="hidden" name="id" value={id} />
      {rows.map((r) => (
        <div key={r.k} className="mb-3 grid grid-cols-[1fr_1fr_2.5rem] items-end gap-2 md:grid-cols-[1fr_9rem_11rem_2.5rem]">
          <label className="col-span-3 block text-xs text-slate-500 md:col-span-1">{L.item}<input name="line_desc" maxLength={300} value={r.d} onChange={(e) => set(r.k, { d: e.target.value })} className={`${inputCls} mt-1`} /></label>
          <label className="block text-xs text-slate-500">{L.price}<input name="line_price" inputMode="decimal" value={r.p} onChange={(e) => set(r.k, { p: e.target.value })} className={`${inputCls} num mt-1`} /></label>
          <label className="block text-xs text-slate-500">{L.qty}<input name="line_qty" inputMode="decimal" placeholder={L.qtyHint} value={r.q} onChange={(e) => set(r.k, { q: e.target.value })} className={`${inputCls} num mt-1`} /></label>
          <button type="button" aria-label={L.remove} onClick={() => setRows((a) => a.filter((x) => x.k !== r.k))} className="grid h-11 place-items-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600"><Icon name="close" className="h-4 w-4" /></button>
        </div>
      ))}
      <div className="flex items-center justify-between gap-3">
        <button type="button" onClick={() => setRows((a) => [...a, { k: Math.max(-1, ...a.map((x) => x.k)) + 1, d: "", q: "", p: "" }])} className="inline-flex h-10 items-center gap-1.5 rounded-xl px-3 text-sm font-semibold text-brand hover:bg-brand-50"><Icon name="plus" className="h-4 w-4" /> {L.add}</button>
        <Save label={L.save} busy={L.saving} />
      </div>
    </form>
  );
}
