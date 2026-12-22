"use client";

import { useCallback, useState, useTransition, type FormEvent, type ReactNode } from "react";
import { saveInvoice } from "@/app/(app)/finance/invoices/actions";
import { parseNum } from "@/lib/num";
import { ScanUpload, type ScanLabels } from "./ScanUpload";
import { Icon } from "./Icon";

type Opt = { value: string; label: string };
type Dir = "purchase" | "sales";
const cls =
  "h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-brand focus:ring-4 focus:ring-brand/10";
const pad = (n: number) => String(n).padStart(2, "0");

function F({ label, children, className = "" }: { label: string; children: ReactNode; className?: string }) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1.5 block text-[13px] font-medium text-slate-600">{label}</span>
      {children}
    </label>
  );
}

export function InvoiceForm({
  parties, accounts, costCenters, lastAccount, cash, methods, canPay, months, years, initial, today, canAddParty, scan, edit, L,
}: {
  /** `days` is the party's payment terms: the due date is filled in from it. */
  parties: (Opt & { days?: number | null })[];
  /** Expense accounts for invoices we owe, revenue accounts for invoices owed to us. `match` is the platform the account is for. */
  accounts: Record<Dir, (Opt & { match?: string })[]>;
  costCenters: Opt[];
  /** The account last used for each party, chosen again automatically. Key: direction + party id. */
  lastAccount: Record<string, string>;
  cash: Opt[];
  methods: Opt[];
  canPay: Record<Dir, boolean>;
  months: string[];
  years: number[];
  initial: { direction: Dir; year: number; month: number; party: string };
  today: string;
  canAddParty: boolean;
  scan: ScanLabels;
  /** Set when changing an invoice that exists. `booked`: it is already in the accounts. */
  edit?: { id: string; booked: boolean; date: string; due: string; account: string; costCenter: string; amount: string; discount: string; taxRate: string; reference: string; description: string; lines: { d: string; q: number; p: number }[] };
  L: Record<string, string>;
}) {
  const [dir, setDir] = useState<Dir>(initial.direction);
  const [year, setYear] = useState(initial.year);
  const [month, setMonth] = useState(initial.month);
  const [party, setParty] = useState(initial.party);
  const [account, setAccount] = useState<string | null>(edit?.account || null);
  const [postChoice, setPost] = useState<boolean | null>(edit ? edit.booked : null);
  const [pickedDate, setDate] = useState<string | null>(edit?.date ?? null);
  const [pickedDue, setDue] = useState<string | null>(edit?.due ?? null);
  const [amount, setAmount] = useState(edit?.amount ?? "");
  const [discount, setDiscount] = useState(edit?.discount ?? "");
  const [taxRate, setTaxRate] = useState(edit?.taxRate ?? "");
  const [extras, setExtras] = useState(!!(edit?.discount || edit?.taxRate));
  const [payNow, setPayNow] = useState(false);
  const [useLines, setUseLines] = useState(!!edit?.lines.length);
  const [lines, setLines] = useState(edit?.lines.length ? edit.lines.map((l, k) => ({ k, d: l.d, q: String(l.q), p: String(l.p) })) : [{ k: 1, d: "", q: "1", p: "" }]);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const onBusy = useCallback((b: boolean) => setUploading(b), []);

  const ym = `${year}-${pad(month)}`;
  const date = pickedDate ?? (today.startsWith(ym) ? today : `${ym}-${pad(new Date(year, month, 0).getDate())}`);
  // Old invoices are normally only kept for reference; this year's also go to the books.
  const post = postChoice ?? year === Number(today.slice(0, 4));
  const partyName = parties.find((p) => p.value === party)?.label ?? "";
  const acc = account ?? lastAccount[dir + party] ?? accounts[dir].find((a) => a.match && a.match === partyName)?.value ?? "";
  const total = lines.reduce((s, l) => s + Math.round(parseNum(l.q) * parseNum(l.p) * 1000) / 1000, 0);
  const base = useLines ? total : parseNum(amount);
  const net = Math.max(0, base - parseNum(discount));
  const tax = Math.round(net * parseNum(taxRate) * 10) / 1000;
  const days = parties.find((p) => p.value === party)?.days;
  const dueBy = new Date(`${date}T00:00:00Z`);
  dueBy.setUTCDate(dueBy.getUTCDate() + (days ?? 0));
  const due = pickedDue ?? (days != null ? dueBy.toISOString().slice(0, 10) : "");
  const fmt = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 3 });
  const setLine = (k: number, p: Partial<(typeof lines)[number]>) => setLines((all) => all.map((l) => (l.k === k ? { ...l, ...p } : l)));

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setError("");
    start(async () => {
      const r = await saveInvoice(fd);
      if (r?.error) {
        setError(r.error);
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    });
  }

  const choice = (d: Dir, title: string, hint: string, icon: string) => (
    <label className={`flex flex-1 cursor-pointer items-center gap-3 rounded-2xl border-2 p-4 transition focus-within:ring-4 focus-within:ring-brand/20 ${dir === d ? "border-brand bg-brand-50" : "border-slate-200 bg-white hover:bg-slate-50"}`}>
      <input type="radio" name="direction" value={d} checked={dir === d} onChange={() => { setDir(d); setAccount(null); }} className="sr-only" />
      <Icon name={icon} className={`h-6 w-6 shrink-0 ${dir === d ? "text-brand" : "text-slate-400"}`} />
      <span>
        <span className="block text-sm font-bold text-slate-900">{title}</span>
        <span className="block text-xs text-slate-500">{hint}</span>
      </span>
    </label>
  );

  return (
    <form onSubmit={submit}>
      {error && (
        <div role="alert" className="mb-5 flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          <Icon name="bad" className="h-4 w-4 shrink-0" /> {error}
        </div>
      )}
      <section className="card mb-6 p-5 md:p-6">
        {edit ? (
          <>
            <input type="hidden" name="id" value={edit.id} />
            <input type="hidden" name="direction" value={dir} />
          </>
        ) : (
          <div className="mb-5 flex flex-col gap-3 sm:flex-row">
            {choice("purchase", L.purchase, L.purchaseHint, "dn")}
            {choice("sales", L.sales, L.salesHint, "up")}
          </div>
        )}
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          <F label={dir === "sales" ? L.customer : L.supplier} className="col-span-2">
            <select name="party_id" required value={party} onChange={(e) => { setParty(e.target.value); setAccount(null); }} className={cls}>
              <option value="">{L.choose}</option>
              {canAddParty && <option value="new">＋ {L.newParty}</option>}
              {parties.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
            </select>
          </F>
          <F label={L.month}>
            <select value={month} onChange={(e) => setMonth(Number(e.target.value))} className={cls}>
              {months.map((m, i) => <option key={m} value={i + 1}>{i + 1} · {m}</option>)}
            </select>
          </F>
          <F label={L.year}>
            <select value={year} onChange={(e) => setYear(Number(e.target.value))} className={cls}>
              {years.map((y) => <option key={y} value={y}>{y}</option>)}
            </select>
          </F>
          <input type="hidden" name="period" value={`${ym}-01`} />
          {party === "new" && (
            <>
              <F label={L.newName} className="col-span-2"><input name="new_party" required className={cls} /></F>
              <F label={L.phone} className="col-span-2"><input name="new_phone" type="tel" dir="ltr" className={cls} /></F>
            </>
          )}
          {!useLines && (
            <F label={L.amount} className="col-span-2">
              <input name="amount" required inputMode="decimal" placeholder="0.000" value={amount} onChange={(e) => setAmount(e.target.value)} className={`${cls} num text-lg font-semibold`} />
            </F>
          )}
          <F label={L.reference}><input name="reference" dir="ltr" defaultValue={edit?.reference} className={cls} /></F>
          <F label={L.date}><input type="date" name="invoice_date" required value={date} onChange={(e) => setDate(e.target.value || null)} className={cls} /></F>
          <F label={L.description} className="col-span-2"><input name="description" defaultValue={edit?.description} className={cls} /></F>
          <F label={L.due}><input type="date" name="due_date" value={due} onChange={(e) => setDue(e.target.value)} className={cls} /></F>
        </div>

        <label className="mt-5 flex w-fit cursor-pointer items-center gap-2 text-sm font-medium text-slate-700">
          <input type="checkbox" checked={useLines} onChange={(e) => setUseLines(e.target.checked)} className="h-4 w-4" /> {L.useLines}
        </label>
        {useLines && (
          <div className="mt-3 rounded-2xl border border-slate-200 p-3">
            {lines.map((l) => (
              <div key={l.k} className="mb-2 grid grid-cols-[1fr_1fr_2.5rem] gap-2 md:grid-cols-[1fr_7rem_9rem_2.5rem]">
                <input name="line_desc" required aria-label={L.item} placeholder={L.item} value={l.d} onChange={(e) => setLine(l.k, { d: e.target.value })} className={`${cls} col-span-3 md:col-span-1`} />
                <input name="line_qty" required inputMode="decimal" aria-label={L.qty} placeholder={L.qty} value={l.q} onChange={(e) => setLine(l.k, { q: e.target.value })} className={`${cls} num`} />
                <input name="line_price" required inputMode="decimal" aria-label={L.price} placeholder={L.price} value={l.p} onChange={(e) => setLine(l.k, { p: e.target.value })} className={`${cls} num`} />
                <button type="button" disabled={lines.length === 1} aria-label={L.remove} onClick={() => setLines((a) => a.filter((x) => x.k !== l.k))} className="grid h-11 place-items-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-30">
                  <Icon name="close" className="h-4 w-4" />
                </button>
              </div>
            ))}
            <div className="flex items-center justify-between gap-3 pt-1">
              <button type="button" onClick={() => setLines((a) => [...a, { k: Math.max(...a.map((x) => x.k)) + 1, d: "", q: "1", p: "" }])} className="inline-flex h-10 items-center gap-1.5 rounded-xl px-3 text-sm font-semibold text-brand hover:bg-brand-50">
                <Icon name="plus" className="h-4 w-4" /> {L.addLine}
              </button>
              <div className="num text-lg font-bold text-slate-900">{L.total}: {fmt(total)}</div>
            </div>
          </div>
        )}
        <label className="mt-4 flex w-fit cursor-pointer items-center gap-2 text-sm font-medium text-slate-700">
          <input type="checkbox" checked={extras} onChange={(e) => { setExtras(e.target.checked); setDiscount(""); setTaxRate(""); }} className="h-4 w-4" /> {L.extras}
        </label>
        {extras && (
          <div className="mt-3 grid grid-cols-2 gap-4 md:grid-cols-4 md:items-end">
            <F label={L.discount}><input name="discount" inputMode="decimal" placeholder="0" value={discount} onChange={(e) => setDiscount(e.target.value)} className={`${cls} num`} /></F>
            <F label={L.taxRate}><input name="tax_rate" inputMode="decimal" placeholder="0" value={taxRate} onChange={(e) => setTaxRate(e.target.value)} className={`${cls} num`} /></F>
            <div className="col-span-2 rounded-xl bg-slate-50 px-4 py-2.5 text-sm text-slate-600">
              {L.tax}: <span className="num">{fmt(tax)}</span>
              <span className="num ms-4 text-base font-bold text-slate-900">{L.due_total}: {fmt(net + tax)}</span>
            </div>
          </div>
        )}
      </section>

      <section className="card mb-6 p-5 md:p-6">
        <h2 className="mb-3 text-[16px] font-semibold text-slate-800">{L.scan}</h2>
        <ScanUpload labels={scan} onBusy={onBusy} />
      </section>

      <section className="card mb-6 p-5 md:p-6">
        <label className={`cursor-pointer items-start gap-3 ${edit?.booked ? "hidden" : "flex"}`}>
          <input type="checkbox" name="post" value="1" checked={post} onChange={(e) => setPost(e.target.checked)} className="mt-1 h-5 w-5" />
          <span>
            <span className="block text-sm font-bold text-slate-900">{L.post}</span>
            <span className="block text-xs leading-relaxed text-slate-500">{L.postHint}</span>
          </span>
        </label>
        {post && (
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <F label={dir === "sales" ? L.revenueAccount : L.expenseAccount}>
            <select name="account_id" required value={acc} onChange={(e) => setAccount(e.target.value)} className={cls}>
              <option value="">{L.choose}</option>
              {accounts[dir].map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}
            </select>
          </F>
          {costCenters.length > 0 && (
            <F label={L.costCenter}>
              <select name="cost_center_id" defaultValue={edit?.costCenter ?? ""} className={cls}>
                <option value="">—</option>
                {costCenters.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
              </select>
            </F>
          )}
          </div>
        )}
        {post && !edit && canPay[dir] && (
          <div className="mt-5 border-t border-slate-100 pt-5">
            <div className="flex gap-2">
              {[false, true].map((v) => (
                <label key={String(v)} className={`flex h-12 flex-1 cursor-pointer items-center justify-center rounded-xl border-2 text-sm font-bold transition focus-within:ring-4 focus-within:ring-brand/20 sm:max-w-52 ${payNow === v ? "border-brand bg-brand-50 text-brand" : "border-slate-200 text-slate-600"}`}>
                  <input type="radio" name="pay_now" value={v ? "1" : "0"} checked={payNow === v} onChange={() => setPayNow(v)} className="sr-only" />
                  {v ? (dir === "sales" ? L.collectNow : L.payNow) : L.later}
                </label>
              ))}
            </div>
            {payNow && (
              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <F label={dir === "sales" ? L.toAccount : L.fromAccount}>
                  <select name="cash_account_id" required className={cls}>{cash.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}</select>
                </F>
                <F label={L.method}>
                  <select name="method" className={cls}>{methods.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}</select>
                </F>
              </div>
            )}
          </div>
        )}
      </section>

      <div className="flex justify-end">
        <button disabled={pending || uploading} className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-brand px-8 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-600 disabled:opacity-50 sm:w-auto">
          {uploading ? scan.busy : pending ? L.saving : L.save}
        </button>
      </div>
    </form>
  );
}
