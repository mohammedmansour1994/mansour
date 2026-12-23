import Link from "next/link";
import { Card, inputCls, btnCls, btnSecondaryCls } from "@/components/ui";
import { SubmitButton } from "@/components/SubmitButton";
import { getI18n } from "@/lib/i18n";
import { MONTH_PAY_COLS, payOf, POLICY_COLS, type MonthPay, type PayPolicy } from "@/lib/pay-policy";
import type { createClient } from "@/lib/supabase/server";
import { saveMonthOrders, setDriverPolicy } from "@/app/(app)/payroll/policy/actions";

/** On a driver's page: the policy they are paid by, and each month's salary calculated from their orders. */
export async function DriverPolicy({ supabase, emp, canCreate, canEdit }: {
  supabase: Awaited<ReturnType<typeof createClient>>;
  emp: { id: string; pay_policy_id?: string | null; pay_housing?: boolean };
  canCreate: boolean;
  canEdit: boolean;
}) {
  const { t, money, locale } = await getI18n();
  const [{ data: pol, error }, { data: pays }] = await Promise.all([
    supabase.from("payroll_policies").select(POLICY_COLS).order("name").limit(500),
    supabase.from("driver_month_pay").select(MONTH_PAY_COLS).eq("employee_id", emp.id).order("month", { ascending: false }).limit(120),
  ]);
  if (error) return null; // the database update for policies has not been applied yet
  const policies = (pol ?? []) as PayPolicy[];
  const byId = new Map(policies.map((p) => [p.id, p]));
  const mine = emp.pay_policy_id ? byId.get(emp.pay_policy_id) : undefined;
  const rows = (pays ?? []) as MonthPay[];
  const lbl = "mb-1.5 block text-[13px] font-medium text-slate-600";
  const heads = ["الشهر", "السياسة", "الطلبات", "قبل الخصم", "الرسوم والإقامة والسكن", "الراتب المحسوب", "دخل السائق في الملف"];

  return (
    <section id="policy" className="scroll-mt-24">
      <Card
        title={t("سياسة الراتب والراتب المحسوب")}
        subtitle={mine ? mine.name : t("لم تُحدد سياسة لهذا السائق")}
        pad={false}
        actions={<Link href="/payroll/policy?tab=saved" className="text-sm font-semibold text-brand hover:underline">{t("كل السياسات")}</Link>}
      >
        {mine?.notes && <p className="mx-5 mb-4 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-800 md:mx-6">{mine.notes}</p>}
        {canEdit && (
          <form action={setDriverPolicy} className="mx-5 mb-4 flex flex-wrap items-end gap-3 md:mx-6 print:hidden">
            <input type="hidden" name="employee_id" value={emp.id} />
            <label className="block min-w-56 flex-1"><span className={lbl}>{t("السياسة")}</span>
              <select name="pay_policy_id" defaultValue={mine?.id ?? ""} key={mine?.id ?? ""} className={inputCls}>
                <option value="">{t("بدون سياسة")}</option>
                {policies.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </label>
            <label className="flex h-11 items-center gap-2 text-sm text-slate-600"><input type="checkbox" name="pay_housing" defaultChecked={emp.pay_housing} className="accent-indigo-600" /> {t("يسكن في سكن الشركة")}</label>
            <SubmitButton className={`${btnSecondaryCls} h-11`}>{t("حفظ السياسة")}</SubmitButton>
          </form>
        )}
        {canCreate && mine && (
          <form action={saveMonthOrders} className="mx-5 mb-4 grid grid-cols-2 items-end gap-3 rounded-2xl bg-slate-50 p-4 ring-1 ring-slate-200 md:mx-6 lg:grid-cols-5 print:hidden">
            <input type="hidden" name="employee_id" value={emp.id} />
            <label className="block"><span className={lbl}>{t("الشهر")}</span><input type="month" name="month" required className={inputCls} /></label>
            <label className="block"><span className={lbl}>{t("إجمالي الطلبات")}</span><input name="orders" required inputMode="numeric" className={`${inputCls} num`} /></label>
            <label className="block"><span className={lbl}>{t("منها طلبات ستاك")}</span><input name="stacked_orders" inputMode="numeric" className={`${inputCls} num`} /></label>
            <label className="block"><span className={lbl}>{t("قيمة الفاتورة (إن وُجدت)")}</span><input name="revenue" inputMode="decimal" className={`${inputCls} num`} /></label>
            <SubmitButton className={`${btnCls} col-span-2 h-11 justify-center lg:col-span-1`}>{t("احسب الراتب")}</SubmitButton>
          </form>
        )}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="text-[12px] text-slate-500"><tr>{heads.map((h, i) => <th key={h} className={`px-4 py-2.5 font-medium ${i > 1 ? "text-end" : "text-start"}`}>{t(h)}</th>)}</tr></thead>
            <tbody>
              {rows.length === 0 && <tr><td colSpan={heads.length} className="px-4 py-8 text-center text-slate-400">{t("لا توجد أشهر محسوبة بعد.")}</td></tr>}
              {rows.map((r) => {
                const p = r.policy_id ? byId.get(r.policy_id) : undefined;
                const c = payOf(p, r);
                return (
                  <tr key={r.id} className="border-t border-slate-100">
                    <td className="whitespace-nowrap px-4 py-2.5 font-semibold text-slate-800">{new Date(`${r.month}T00:00:00`).toLocaleDateString(locale, { month: "long", year: "numeric" })}</td>
                    <td className="px-4 py-2.5 text-slate-600">{p?.name ?? r.method_label ?? "—"}</td>
                    <td className="num px-4 py-2.5 text-end">{r.orders}{r.stacked_orders ? <span className="text-xs text-slate-400"> ({r.stacked_orders} {t("ستاك")})</span> : null}</td>
                    <td className="num px-4 py-2.5 text-end">{c ? money(c.gross) : "—"}</td>
                    <td className="num px-4 py-2.5 text-end text-coral">{c && c.charges + c.deductions ? money(c.charges + c.deductions) : "—"}</td>
                    <td className="num px-4 py-2.5 text-end font-extrabold text-slate-900">{c ? <>{money(c.net)}{c.estimated && <span className="block text-[11px] font-medium text-amber-600">{t("تقديري")}</span>}</> : <span className="text-xs font-medium text-slate-400">{t("لا تكفي البيانات")}</span>}</td>
                    <td className="num px-4 py-2.5 text-end text-slate-500">{r.file_income === null ? "—" : money(r.file_income)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="px-5 py-3 text-xs text-slate-500 md:px-6">{t("محسوب للمراجعة قبل خصم المخالفات والسلف وعجز الكاش الموجودة في كشف الحساب.")}</p>
      </Card>
    </section>
  );
}
