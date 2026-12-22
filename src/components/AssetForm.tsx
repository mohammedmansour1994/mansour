"use client";

import { useState, useTransition, type FormEvent } from "react";
import { saveAsset } from "@/app/(app)/finance/assets/actions";
import { parseNum } from "@/lib/num";
import type { Asset } from "@/lib/assets";
import { Field, btnCls, inputCls } from "./form";
import { Icon } from "./Icon";

type Opt = { value: string; label: string };

/** Add a fixed asset, or change one. `locked`: it is in the books, so its cost and dates stay as they are. */
export function AssetForm({ asset: a, locked = false, today, accounts, vehicles, costCenters, cash, suppliers, methods, L }: {
  asset?: Asset; locked?: boolean; today: string; accounts: Opt[]; vehicles: Opt[]; costCenters: Opt[]; cash: Opt[]; suppliers: Opt[]; methods: Opt[]; L: Record<string, string>;
}) {
  const [pay, setPay] = useState("none");
  const [date, setDate] = useState(a?.purchase_date ?? today);
  const [cost, setCost] = useState(a ? String(Number(a.cost)) : "");
  const [salvage, setSalvage] = useState(a ? String(Number(a.salvage)) : "");
  const [life, setLife] = useState(a ? String(Math.round((a.life_months / 12) * 1000) / 1000) : "5");
  const [method, setMethod] = useState(a?.method ?? "straight");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const months = Math.round(parseNum(life) * 12);
  const monthly = months > 0 ? Math.max(0, method === "straight" ? (parseNum(cost) - parseNum(salvage)) / months : (parseNum(cost) * 2) / months) : 0;
  const select = (name: string, list: Opt[], value?: string | null, empty?: string) => (
    <select name={name} defaultValue={value ?? ""} required={empty === undefined} className={inputCls}>
      {empty !== undefined && <option value="">{empty}</option>}
      {list.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  );

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setError("");
    start(async () => {
      const r = await saveAsset(fd);
      if (r?.error) setError(r.error);
    });
  }

  return (
    <form onSubmit={submit} className="grid grid-cols-2 gap-3 md:grid-cols-4">
      {a && <input type="hidden" name="id" value={a.id} />}
      <Field label={L.name + " *"} className="col-span-2"><input name="name" required defaultValue={a?.name} className={inputCls} /></Field>
      <Field label={L.account + " *"} className="col-span-2">
        {locked ? <><input type="hidden" name="account_id" value={a!.account_id} /><input disabled value={accounts.find((x) => x.value === a!.account_id)?.label ?? ""} className={`${inputCls} opacity-60`} /></> : select("account_id", accounts, a?.account_id ?? accounts[0]?.value)}
      </Field>
      <Field label={L.cost + " *"}><input name="cost" required readOnly={locked} inputMode="decimal" value={cost} onChange={(e) => setCost(e.target.value)} className={`${inputCls} num font-semibold read-only:opacity-60`} /></Field>
      <Field label={L.date + " *"}><input type="date" name="purchase_date" required readOnly={locked} value={date} onChange={(e) => setDate(e.target.value)} className={`${inputCls} read-only:opacity-60`} /></Field>
      <Field label={L.life + " *"}><input name="life_years" required inputMode="decimal" value={life} onChange={(e) => setLife(e.target.value)} className={`${inputCls} num`} /></Field>
      <Field label={L.salvage}><input name="salvage" inputMode="decimal" placeholder="0" value={salvage} onChange={(e) => setSalvage(e.target.value)} className={`${inputCls} num`} /></Field>
      <Field label={L.method} className="col-span-2">
        <select name="method" value={method} onChange={(e) => setMethod(e.target.value)} className={inputCls}>{methods.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
      </Field>
      <div className="col-span-2 flex items-end"><p className="w-full rounded-xl bg-slate-50 px-4 py-3 text-sm text-slate-600">{method === "straight" ? L.monthly : L.firstMonth}: <b className="num text-slate-900">{monthly.toLocaleString("en-US", { maximumFractionDigits: 3 })}</b></p></div>

      <details className="col-span-2 md:col-span-4" open={!!a}>
        <summary className="w-fit cursor-pointer py-2 text-sm font-semibold text-brand">{L.more}</summary>
        <div className="mt-2 grid grid-cols-2 gap-3 md:grid-cols-4">
          <Field label={L.vehicle}>{select("vehicle_id", vehicles, a?.vehicle_id, "—")}</Field>
          <Field label={L.costCenter}>{select("cost_center_id", costCenters, a?.cost_center_id, "—")}</Field>
          <Field label={L.prior}><input name="prior" readOnly={locked} inputMode="decimal" placeholder="0" defaultValue={a && Number(a.prior) ? Number(a.prior) : ""} className={`${inputCls} num read-only:opacity-60`} /></Field>
          <Field label={L.start}><input type="date" name="start_month" readOnly={locked} defaultValue={a?.start_month} className={`${inputCls} read-only:opacity-60`} /></Field>
          <p className="col-span-2 text-xs text-slate-500 md:col-span-4">{L.priorHint}</p>
          <Field label={L.notes} className="col-span-2 md:col-span-4"><input name="notes" defaultValue={a?.notes ?? ""} className={inputCls} /></Field>
        </div>
      </details>

      {!a && (
        <>
          <Field label={L.pay} className="col-span-2">
            <select name="pay" value={pay} onChange={(e) => setPay(e.target.value)} className={inputCls}>
              <option value="none">{L.payNone}</option>
              <option value="cash">{L.payCash}</option>
              <option value="supplier">{L.paySupplier}</option>
            </select>
          </Field>
          {pay === "cash" && <Field label={L.from + " *"} className="col-span-2">{select("cash_account_id", cash, cash[0]?.value)}</Field>}
          {pay === "supplier" && <Field label={L.supplier + " *"} className="col-span-2">{select("party_id", suppliers, suppliers[0]?.value)}</Field>}
        </>
      )}
      {error && <div role="alert" className="col-span-2 flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 md:col-span-4"><Icon name="bad" className="h-4 w-4 shrink-0" /> {error}</div>}
      <div className="col-span-2 flex justify-end md:col-span-4"><button disabled={pending} className={`${btnCls} h-11`}>{pending ? L.saving : L.save}</button></div>
    </form>
  );
}
