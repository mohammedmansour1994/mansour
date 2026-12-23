"use client";

import { useState } from "react";
import { inputCls, btnCls } from "@/lib/form-classes";
import { SubmitButton } from "@/components/SubmitButton";
import { calcPay, CLIENT_RATES, parseAmount, POLICY_METHOD_LABELS, POLICY_VEHICLE_LABELS, type PayPolicy, type PolicyMethod, type PolicyVehicle } from "@/lib/pay-policy";
import { savePolicy } from "./actions";

const VEHICLES: PolicyVehicle[] = ["car", "motorbike"];
const METHODS: PolicyMethod[] = ["per_order", "target", "share"];
const NEW_TIERS = [
  { from: "0", fixed: "0", rate: "0.300" },
  { from: "390", fixed: "15", rate: "0.350" },
  { from: "440", fixed: "35", rate: "0.400" },
  { from: "485", fixed: "40", rate: "0.400" },
];
const fix = (n: number) => Number(n).toFixed(3);

/** Create or edit a policy, with the salary worked out live for a number of orders. `dict` holds the page's words in the chosen language. */
export function PolicyForm({ policy, contracts, dict }: { policy?: PayPolicy; contracts: string[]; dict: Record<string, string> }) {
  const t = (s: string) => dict[s] ?? s;
  const [contract, setContract] = useState(policy?.contract_type ?? "");
  const [vehicle, setVehicle] = useState<PolicyVehicle>(policy?.vehicle_type ?? "car");
  const [method, setMethod] = useState<PolicyMethod>(policy?.method ?? "per_order");
  // Each vehicle keeps its own prices while the person switches between them.
  const [client, setClient] = useState(() => ({
    ...CLIENT_RATES,
    ...(policy ? { [policy.vehicle_type]: { order: fix(policy.client_order_rate), stacked: fix(policy.client_stacked_rate) } } : {}),
  }));
  const [v, setV] = useState<Record<string, string>>(() => ({
    order_rate: policy ? fix(policy.order_rate) : "0.600",
    stacked_rate: policy ? fix(policy.stacked_rate) : "0.150",
    stacked_weight: String(policy?.stacked_weight ?? "0.5"),
    min_orders: policy?.method === "per_order" && policy.tiers[0] ? String(policy.tiers[0].from) : "",
    short_rate: policy?.method === "per_order" && policy.tiers[0] ? fix(policy.tiers[0].rate) : "",
    company_charge: policy ? fix(policy.company_charge) : "",
    vehicle_rent: policy ? fix(policy.vehicle_rent) : "",
    per_order_charge: policy ? fix(policy.per_order_charge) : "",
    residency_deduction: policy ? fix(policy.residency_deduction) : "11.250",
    housing_deduction: policy ? fix(policy.housing_deduction) : "25.000",
  }));
  const [tiers, setTiers] = useState(() => (policy?.method === "target" && policy.tiers.length ? policy.tiers.map((x) => ({ from: String(x.from), fixed: String(x.fixed), rate: fix(x.rate) })) : NEW_TIERS));
  const [orders, setOrders] = useState("450");
  const [stacked, setStacked] = useState("10");
  const [housing, setHousing] = useState(false);

  const a = (s: string) => (s ? parseAmount(s) ?? 0 : 0);
  const count = a(orders);
  const pay = a(stacked) > count ? null : calcPay(
    {
      id: "", name: "", contract_type: null, notes: null, vehicle_type: vehicle, method,
      client_order_rate: a(client[vehicle].order), client_stacked_rate: a(client[vehicle].stacked),
      order_rate: a(v.order_rate), stacked_rate: a(v.stacked_rate),
      tiers: method === "per_order" ? [{ from: a(v.min_orders), fixed: 0, rate: a(v.short_rate) }] : tiers.map((x) => ({ from: a(x.from), fixed: a(x.fixed), rate: a(x.rate) })), stacked_weight: a(v.stacked_weight),
      company_charge: a(v.company_charge), vehicle_rent: a(v.vehicle_rent), per_order_charge: a(v.per_order_charge),
      residency_deduction: a(v.residency_deduction), housing_deduction: a(v.housing_deduction),
    },
    { orders: count, stacked: a(stacked), revenue: null, housing },
  );

  const box = "rounded-2xl border border-slate-200 p-4";
  const field = (key: string, label: string, unit: string) => (
    <label className="block" key={key}>
      <span className="mb-1.5 block text-[13px] font-medium text-slate-600">{t(label)}</span>
      <span className="relative block">
        <input name={key} inputMode="decimal" value={v[key]} onChange={(e) => setV({ ...v, [key]: e.target.value })} className={`${inputCls} num pe-24`} />
        {unit && <span className="pointer-events-none absolute inset-y-0 end-3 grid place-items-center text-xs text-slate-400">{t(unit)}</span>}
      </span>
    </label>
  );
  const step = (n: number, title: string) => (
    <h3 className="mb-4 flex items-center gap-2.5 text-[15px] font-semibold text-slate-800">
      <span className="grid h-7 w-7 place-items-center rounded-lg bg-indigo-50 text-sm font-bold text-brand ring-1 ring-indigo-100">{n}</span>
      {t(title)}
    </h3>
  );
  const row = (label: string, value: number, strong = false) => (
    <div className={`flex justify-between gap-3 ${strong ? "border-t border-slate-200 pt-2 text-base font-extrabold text-slate-900" : "text-slate-600"}`}>
      <dt>{t(label)}</dt>
      <dd className="num" dir="ltr">{fix(value)}</dd>
    </div>
  );

  return (
    <form action={savePolicy} className="space-y-6">
      {policy && <input type="hidden" name="id" value={policy.id} />}
      <section className="card p-5 md:p-6">
        {step(1, "العقد والمركبة وأسعار الجهة")}
        <div className="mb-4 grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1.5 block text-[13px] font-medium text-slate-600">{t("العقد المسجل في بيانات السائقين")}</span>
            <select name="contract_type" value={contract} onChange={(e) => setContract(e.target.value)} className={inputCls}>
              <option value="">{t("كل العقود")}</option>
              {contracts.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </label>
          <label className="block">
            <span className="mb-1.5 block text-[13px] font-medium text-slate-600">{t("نوع المركبة لهذه السياسة")}</span>
            <select name="vehicle_type" value={vehicle} onChange={(e) => setVehicle(e.target.value as PolicyVehicle)} className={inputCls}>
              {VEHICLES.map((k) => <option key={k} value={k}>{t(POLICY_VEHICLE_LABELS[k])}</option>)}
            </select>
          </label>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          {VEHICLES.map((k) => {
            const on = k === vehicle;
            return (
              <div key={k} className={`rounded-2xl border p-4 ${on ? "border-brand bg-indigo-50 ring-1 ring-brand" : "border-slate-200 opacity-60"}`}>
                <div className="mb-3 flex items-center justify-between">
                  <span className="font-semibold text-slate-800">{t(POLICY_VEHICLE_LABELS[k])}</span>
                  {on && <span className="rounded-md bg-white px-2 py-0.5 text-xs font-semibold text-brand ring-1 ring-indigo-200">{t("المركبة المختارة")}</span>}
                </div>
                {(["order", "stacked"] as const).map((f) => (
                  <label key={f} className="mb-3 block last:mb-0">
                    <span className="mb-1.5 block text-[13px] font-medium text-slate-600">{t(f === "order" ? "قيمة الطلب العادي" : "قيمة طلب الستاك / الدبل أوردر")}</span>
                    <span className="relative block">
                      <input
                        name={on ? `client_${f}_rate` : undefined}
                        disabled={!on}
                        inputMode="decimal"
                        value={client[k][f]}
                        onChange={(e) => setClient({ ...client, [k]: { ...client[k], [f]: e.target.value } })}
                        className={`${inputCls} num pe-24`}
                      />
                      <span className="pointer-events-none absolute inset-y-0 end-3 grid place-items-center text-xs text-slate-400">{t("د.ك / طلب")}</span>
                    </span>
                  </label>
                ))}
              </div>
            );
          })}
        </div>
        <p className="mt-3 text-xs text-slate-500">{t("أسعار الجهة هي ما تدفعه المنصة للشركة عن الطلب، وليست راتب السائق.")}</p>
      </section>

      <section className="card p-5 md:p-6">
        {step(2, "طريقة حساب راتب السائق")}
        <div className="mb-4 grid gap-2 sm:grid-cols-3">
          {METHODS.map((m) => (
            <label key={m} className={`flex cursor-pointer items-center gap-2.5 rounded-xl border px-3.5 py-3 text-sm font-semibold ${m === method ? "border-brand bg-indigo-50 text-brand ring-1 ring-brand" : "border-slate-200 text-slate-600"}`}>
              <input type="radio" name="method" value={m} checked={m === method} onChange={() => setMethod(m)} className="accent-indigo-600" />
              {t(POLICY_METHOD_LABELS[m])}
            </label>
          ))}
        </div>
        {method === "per_order" && (
          <div className={`${box} grid gap-4 sm:grid-cols-2`}>
            {field("order_rate", "للسائق عن الطلب العادي", "د.ك / طلب")}
            {field("stacked_rate", "للسائق عن طلب الستاك", "د.ك / طلب")}
            {field("min_orders", "الحد الأدنى للطلبات في الشهر (اختياري)", "طلب")}
            {field("short_rate", "خصم كل طلب ناقص عن الحد الأدنى", "د.ك / طلب")}
          </div>
        )}
        {method === "share" && (
          <div className={`${box} grid gap-4 sm:grid-cols-3`}>
            {field("company_charge", "رسوم الشركة", "د.ك / شهر")}
            {field("vehicle_rent", "إيجار المركبة", "د.ك / شهر")}
            {field("per_order_charge", "رسوم عن كل طلب", "د.ك / طلب")}
          </div>
        )}
        {method === "target" && (
          <div className={box}>
            <div className="mb-4 sm:w-1/2">{field("stacked_weight", "طلب الستاك يُحسب كم طلب؟", "")}</div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[420px] text-sm">
                <thead className="text-[12px] text-slate-500">
                  <tr>{["من عدد طلبات", "مبلغ ثابت (د.ك)", "لكل طلب محسوب (د.ك)"].map((h) => <th key={h} className="px-1.5 pb-2 text-start font-medium">{t(h)}</th>)}</tr>
                </thead>
                <tbody>
                  {tiers.map((x, i) => (
                    <tr key={i}>
                      {(["from", "fixed", "rate"] as const).map((k) => (
                        <td key={k} className="p-1.5">
                          <input
                            name={`tier_${k}_${i}`}
                            aria-label={`${t(k === "from" ? "من عدد طلبات" : k === "fixed" ? "مبلغ ثابت (د.ك)" : "لكل طلب محسوب (د.ك)")} ${i + 1}`}
                            inputMode="decimal"
                            value={x[k]}
                            onChange={(e) => setTiers(tiers.map((y, j) => (j === i ? { ...y, [k]: e.target.value } : y)))}
                            className={`${inputCls} num`}
                          />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="mt-2 flex gap-4 text-sm font-semibold">
              {tiers.length < 6 && <button type="button" onClick={() => setTiers([...tiers, { from: "", fixed: "", rate: "" }])} className="text-brand hover:underline">{t("إضافة شريحة")}</button>}
              {tiers.length > 1 && <button type="button" onClick={() => setTiers(tiers.slice(0, -1))} className="text-rose-600 hover:underline">{t("حذف آخر شريحة")}</button>}
            </div>
          </div>
        )}
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          {field("residency_deduction", "خصم الإقامة", "د.ك / شهر")}
          {field("housing_deduction", "خصم السكن (لمن يسكن في سكن الشركة)", "د.ك / شهر")}
        </div>
      </section>

      <section className="card p-5 md:p-6">
        {step(3, "مثال على الراتب")}
        <div className="grid gap-5 md:grid-cols-2">
          <div className="space-y-3">
            <label className="block"><span className="mb-1.5 block text-[13px] font-medium text-slate-600">{t("إجمالي الطلبات")}</span><input inputMode="numeric" value={orders} onChange={(e) => setOrders(e.target.value)} className={`${inputCls} num`} /></label>
            <label className="block"><span className="mb-1.5 block text-[13px] font-medium text-slate-600">{t("منها طلبات ستاك")}</span><input inputMode="numeric" value={stacked} onChange={(e) => setStacked(e.target.value)} className={`${inputCls} num`} /></label>
            <label className="flex items-center gap-2 text-sm text-slate-600"><input type="checkbox" checked={housing} onChange={(e) => setHousing(e.target.checked)} className="accent-indigo-600" /> {t("يسكن في سكن الشركة")}</label>
          </div>
          <dl className="space-y-2 rounded-2xl bg-slate-50 p-4 text-sm ring-1 ring-slate-200">
            {pay ? (
              <>
                {row(method === "share" ? "قيمة الفاتورة (تقديرية)" : "أجر الطلبات", pay.gross)}
                {pay.charges > 0 && row(method === "per_order" ? "خصم النقص عن الحد الأدنى" : "رسوم الشركة والإيجار", -pay.charges)}
                {pay.deductions > 0 && row("الإقامة والسكن", -pay.deductions)}
                {row("الراتب المحسوب", pay.net, true)}
              </>
            ) : <p className="text-slate-500">{t("راجع عدد الطلبات: طلبات الستاك جزء من إجمالي الطلبات")}</p>}
          </dl>
        </div>
      </section>

      <section className="card grid gap-4 p-5 sm:grid-cols-2 md:p-6">
        <label className="block"><span className="mb-1.5 block text-[13px] font-medium text-slate-600">{t("اسم السياسة")}</span><input name="name" maxLength={120} defaultValue={policy?.name ?? ""} placeholder={t("يُكتب تلقائياً إذا تركته فارغاً")} className={inputCls} /></label>
        <label className="block"><span className="mb-1.5 block text-[13px] font-medium text-slate-600">{t("ملاحظات")}</span><input name="notes" maxLength={500} defaultValue={policy?.notes ?? ""} className={inputCls} /></label>
        <div className="sm:col-span-2"><SubmitButton className={btnCls}>{t(policy ? "حفظ التعديل" : "حفظ السياسة")}</SubmitButton></div>
      </section>
    </form>
  );
}
