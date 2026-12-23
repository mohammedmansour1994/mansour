import { redirect } from "next/navigation";
import { getCtx } from "@/lib/auth";
import { getI18n } from "@/lib/i18n";
import { finOptions } from "@/lib/fin-options";
import { sp1, todayIso } from "@/lib/gl";
import { PAY_METHODS, paysDirectly } from "@/lib/spend";
import { PaySource } from "@/components/PaySource";
import { Card, Field, Flash, PageHeader, btnCls, inputCls } from "@/components/ui";
import { SubmitButton } from "@/components/SubmitButton";
import { issueDirectPayment } from "../../spend-actions";

/** Payment voucher without a spend request: the general manager and finance users who issue vouchers (the database enforces it too). */
export default async function PaymentPage({ searchParams }: PageProps<"/finance/vouchers/payment">) {
  const ctx = await getCtx();
  if (!paysDirectly(ctx)) redirect("/finance/requests/new");
  const sp = await searchParams;
  const { t, lang } = await getI18n();
  const o = await finOptions(lang);
  const counters = o.gl.postable.filter((a) => !a.is_cash);
  const groups = [
    { label: t("المصروفات"), list: counters.filter((a) => a.type === "expense") },
    { label: t("سداد الموردين والجهات"), list: counters.filter((a) => a.subledger === "party" && a.type === "liability") },
    { label: t("الموظفون والسائقون (رواتب، سلف، عهد)"), list: counters.filter((a) => a.subledger === "employee") },
    { label: t("أخرى"), list: counters.filter((a) => !a.subledger && a.type !== "expense" && a.type !== "revenue") },
  ];
  const preEmployee = sp1(sp, "employee");

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader module="finance" icon="receipt" title={t("سند صرف جديد")} subtitle={t("يُرقَّم تلقائياً ويُرحَّل إلى الأستاذ العام فور الإصدار")} />
      <Flash error={sp1(sp, "error") || undefined} />
      <form action={issueDirectPayment}>
        <Card title={t("بيانات السند")}>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Field label={t("الشركة") + " *"}>
              <select name="company_id" required className={inputCls}>
                {ctx.companies.map((c) => <option key={c.id} value={c.id}>{lang === "en" ? c.name_en || c.name : c.name}</option>)}
              </select>
            </Field>
            <Field label={t("التاريخ") + " *"}>
              <input type="date" name="voucher_date" required defaultValue={todayIso()} className={inputCls} />
            </Field>
            <Field label={t("المبلغ (د.ك)") + " *"}>
              <input name="amount" required inputMode="decimal" placeholder="0.000" className={`${inputCls} num text-lg font-semibold`} />
            </Field>
            <Field label={t("صُرف من") + " *"}>
              <PaySource name="cash_account_id" accounts={o.gl.postable.filter((a) => a.is_cash)} />
            </Field>
            <Field label={t("بند الصرف") + " *"} className="md:col-span-2">
              <select name="counter_account_id" required className={inputCls}>
                <option value="">{t("اختر…")}</option>
                {groups.map((g) => (
                  <optgroup key={g.label} label={g.label}>
                    {g.list.map((a) => <option key={a.id} value={a.id}>{o.acc(a).label}</option>)}
                  </optgroup>
                ))}
              </select>
            </Field>
            <Field label={t("الموظف / السائق")}>
              <select name="employee_id" defaultValue={preEmployee} className={inputCls}>
                <option value="">—</option>
                {o.employees.map((e) => <option key={e.value} value={e.value}>{e.label}</option>)}
              </select>
            </Field>
            <Field label={t("المورد أو الجهة")}>
              <select name="party_id" defaultValue={sp1(sp, "party")} className={inputCls}>
                <option value="">—</option>
                {o.parties.map((e) => <option key={e.value} value={e.value}>{e.label}</option>)}
              </select>
            </Field>
            <Field label={t("اسم المستلم (إن لم يكن مسجلاً)")}>
              <input name="payee_name" className={inputCls} />
            </Field>
            <Field label={t("طريقة الدفع")}>
              <select name="method" className={inputCls}>
                {Object.entries(PAY_METHODS).map(([k, l]) => <option key={k} value={k}>{t(l)}</option>)}
              </select>
            </Field>
            <Field label={t("رقم الشيك أو التحويل")}>
              <input name="reference" className={inputCls} />
            </Field>
            <Field label={t("مركز التكلفة")}>
              <select name="cost_center_id" className={inputCls}>
                <option value="">—</option>
                {o.costCenters.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
              </select>
            </Field>
            <Field label={t("البيان") + " *"} className="md:col-span-2">
              <input name="description" required className={inputCls} placeholder={t("مثال: فاتورة كهرباء السكن شهر ديسمبر")} />
            </Field>
            <Field label={t("المرفقات")} className="md:col-span-2">
              <input type="file" name="files" multiple accept="image/*,application/pdf" className={`${inputCls} py-2`} />
            </Field>
          </div>
        </Card>
        <div className="flex justify-end">
          <SubmitButton className={btnCls}>{t("إصدار سند الصرف")}</SubmitButton>
        </div>
      </form>
    </div>
  );
}
