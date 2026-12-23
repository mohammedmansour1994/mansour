import { requireCap } from "@/lib/auth";
import { getI18n } from "@/lib/i18n";
import { finOptions } from "@/lib/fin-options";
import { sp1, todayIso } from "@/lib/gl";
import { EMP_TXN } from "@/lib/spend";
import { Card, Field, Flash, PageHeader, btnCls, inputCls } from "@/components/ui";
import { SubmitButton } from "@/components/SubmitButton";
import { Icon } from "@/components/Icon";
import { createEmployeeTxn } from "../spend-actions";

/** Fines, deductions, damages, custody settlement and dues on a driver's / employee's own account. */
export default async function EmployeeTxnPage({ searchParams }: PageProps<"/finance/employee-txn">) {
  const ctx = await requireCap("je.create");
  const sp = await searchParams;
  const { t, lang } = await getI18n();
  const o = await finOptions(lang);
  const code = new Map(o.gl.postable.map((a) => [a.code, a]));
  const expenses = o.gl.postable.filter((a) => a.type === "expense");
  const pre = sp1(sp, "employee");
  const preType = sp1(sp, "type") || "fine";

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader
        module="finance"
        icon="fine"
        title={t("حركة على حساب سائق / موظف")}
        subtitle={t("غرامات، خصومات، تلفيات، تسوية عهد ومستحقات. تُسجَّل في كشف حساب الشخص بعد الاعتماد")}
      />
      <Flash error={sp1(sp, "error") || undefined} />
      <div className="grid gap-6 lg:grid-cols-3">
        <form key={preType} action={createEmployeeTxn} className="lg:col-span-2">
          <Card title={t("بيانات الحركة")}>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <Field label={t("نوع الحركة") + " *"} className="md:col-span-2">
                <select name="txn_type" required defaultValue={preType} className={inputCls}>
                  {Object.entries(EMP_TXN).map(([k, v]) => <option key={k} value={k}>{t(v.label)}</option>)}
                </select>
              </Field>
              <Field label={t("السائق / الموظف") + " *"} className="md:col-span-2">
                <select name="employee_id" required defaultValue={pre} className={inputCls}>
                  <option value="">{t("اختر…")}</option>
                  {o.employees.map((e) => <option key={e.value} value={e.value}>{e.label}</option>)}
                </select>
              </Field>
              <Field label={t("الشركة") + " *"}>
                <select name="company_id" required className={inputCls}>
                  {ctx.companies.map((c) => <option key={c.id} value={c.id}>{lang === "en" ? c.name_en || c.name : c.name}</option>)}
                </select>
              </Field>
              <Field label={t("التاريخ") + " *"}>
                <input type="date" name="entry_date" required defaultValue={todayIso()} className={inputCls} />
              </Field>
              <Field label={t("المبلغ (د.ك)") + " *"}>
                <input name="amount" required inputMode="decimal" placeholder="0.000" className={`${inputCls} num text-lg font-semibold`} />
              </Field>
              <Field label={t("السيارة (إن وجدت)")}>
                <select name="vehicle_id" className={inputCls}>
                  <option value="">—</option>
                  {o.vehicles.map((v) => <option key={v.value} value={v.value}>{v.label}</option>)}
                </select>
              </Field>
              <Field label={t("بند المصروف (لتسوية العهدة فقط)")} className="md:col-span-2">
                <select name="expense_account" className={inputCls}>
                  <option value="">{t("مصروفات أخرى")}</option>
                  {expenses.map((a) => <option key={a.id} value={a.id}>{o.acc(a).label}</option>)}
                </select>
              </Field>
              <Field label={t("البيان") + " *"} className="md:col-span-2">
                <input name="description" required className={inputCls} placeholder={t("مثال: مخالفة سرعة بتاريخ 3/12 رقم 55123")} />
              </Field>
              <Field label={t("رقم المرجع")}>
                <input name="reference" className={inputCls} />
              </Field>
              <Field label={t("المستندات المؤيدة")}>
                <input type="file" name="files" multiple accept="image/*,application/pdf" className={`${inputCls} py-2`} />
              </Field>
            </div>
          </Card>
          <div className="flex justify-end">
            <SubmitButton className={btnCls}>{t("حفظ وإرسال للاعتماد")}</SubmitButton>
          </div>
        </form>

        <Card title={t("كيف تُسجَّل كل حركة")}>
          <ul className="space-y-3 text-sm">
            {Object.entries(EMP_TXN).map(([k, v]) => (
              <li key={k} className="rounded-xl bg-slate-50 p-3">
                <div className="flex items-center gap-2 font-semibold text-slate-800">
                  <Icon name="journal" className="h-4 w-4 text-brand" /> {t(v.label)}
                </div>
                <div className="mt-1 text-xs text-slate-500">
                  {t("مدين")}: {v.dr} {code.get(v.dr) ? `· ${lang === "en" ? code.get(v.dr)!.name_en || code.get(v.dr)!.name_ar : code.get(v.dr)!.name_ar}` : ""}
                  <br />
                  {t("دائن")}: {v.cr} {code.get(v.cr) ? `· ${lang === "en" ? code.get(v.cr)!.name_en || code.get(v.cr)!.name_ar : code.get(v.cr)!.name_ar}` : ""}
                </div>
                {v.hint && <div className="mt-1 text-xs text-slate-500">{t(v.hint)}</div>}
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-slate-500">{t("السلف والعهد النقدية تُصرف عبر طلب صرف ثم سند صرف. وسداد السائق نقداً يكون بسند قبض.")}</p>
        </Card>
      </div>
    </div>
  );
}
