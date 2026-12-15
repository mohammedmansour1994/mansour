import { getCtx } from "@/lib/auth";
import { getI18n } from "@/lib/i18n";
import { finOptions } from "@/lib/fin-options";
import { todayIso } from "@/lib/gl";
import { PRIORITY } from "@/lib/spend";
import { saveRequest } from "@/app/(app)/finance/spend-actions";
import { Card, Field, btnCls, btnSecondaryCls, inputCls } from "./ui";
import { PayeeFields } from "./PayeeFields";

type V = Record<string, string | number | null | undefined>;

/** Create / edit a spend request. Supporting documents are mandatory before it can be submitted. */
export async function RequestForm({ values = {}, hasFiles = false }: { values?: V; hasFiles?: boolean }) {
  const ctx = await getCtx();
  const { t, lang } = await getI18n();
  const o = await finOptions(lang);
  const v = (k: string) => (values[k] == null ? "" : String(values[k]));
  const groups: { label: string; accounts: typeof o.gl.postable }[] = [
    { label: t("المصروفات"), accounts: o.gl.postable.filter((a) => a.type === "expense") },
    { label: t("سلف وعهد وقروض للموظفين والسائقين"), accounts: o.gl.postable.filter((a) => a.subledger === "employee" && a.type === "asset") },
    { label: t("سداد مستحقات (موردون، رواتب، مستحقات)"), accounts: o.gl.postable.filter((a) => a.type === "liability") },
    { label: t("أصول ثابتة ومدفوعات مقدمة"), accounts: o.gl.postable.filter((a) => a.type === "asset" && !a.subledger && !a.is_cash) },
  ];

  return (
    <form action={saveRequest}>
      {values.id && <input type="hidden" name="id" value={v("id")} />}
      <Card title={t("بيانات الطلب")}>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Field label={t("الشركة") + " *"}>
            <select name="company_id" required defaultValue={v("company_id") || ctx.companies[0]?.id} className={inputCls}>
              {ctx.companies.map((c) => (
                <option key={c.id} value={c.id}>{lang === "en" ? c.name_en || c.name : c.name}</option>
              ))}
            </select>
          </Field>
          <Field label={t("تاريخ الطلب") + " *"}>
            <input type="date" name="request_date" required defaultValue={v("request_date") || todayIso()} className={inputCls} />
          </Field>
          <Field label={t("بند الصرف") + " *"}>
            <select name="account_id" required defaultValue={v("account_id")} className={inputCls}>
              <option value="">{t("اختر…")}</option>
              {groups.map((g) => (
                <optgroup key={g.label} label={g.label}>
                  {g.accounts.map((a) => (
                    <option key={a.id} value={a.id}>{o.acc(a).label}</option>
                  ))}
                </optgroup>
              ))}
            </select>
          </Field>
          <Field label={t("المبلغ (د.ك)") + " *"}>
            <input name="amount" required inputMode="decimal" defaultValue={v("amount")} placeholder="0.000" className={`${inputCls} num text-lg font-semibold`} />
          </Field>
          <Field label={t("البيان / سبب الصرف") + " *"} className="md:col-span-2">
            <textarea name="description" required rows={2} defaultValue={v("description")} className={`${inputCls} h-auto py-2.5`} />
          </Field>
          <PayeeFields
            employees={o.employees}
            parties={o.parties}
            initial={values as Record<string, string | null>}
            labels={{
              type: t("المستفيد") + " *",
              employee: t("موظف / سائق"),
              party: t("مورد أو جهة"),
              other: t("أخرى"),
              name: t("اسم المستفيد"),
              choose: t("اختر…"),
            }}
          />
          <Field label={t("مركز التكلفة")}>
            <select name="cost_center_id" defaultValue={v("cost_center_id")} className={inputCls}>
              <option value="">—</option>
              {o.costCenters.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
            </select>
          </Field>
          <Field label={t("السيارة (إن وجدت)")}>
            <select name="vehicle_id" defaultValue={v("vehicle_id")} className={inputCls}>
              <option value="">—</option>
              {o.vehicles.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
            </select>
          </Field>
          <Field label={t("مطلوب قبل")}>
            <input type="date" name="needed_by" defaultValue={v("needed_by")} className={inputCls} />
          </Field>
          <Field label={t("الأولوية")}>
            <select name="priority" defaultValue={v("priority") || "normal"} className={inputCls}>
              {Object.entries(PRIORITY).map(([k, l]) => <option key={k} value={k}>{t(l)}</option>)}
            </select>
          </Field>
        </div>
      </Card>
      <Card title={t("المستندات المؤيدة") + (hasFiles ? "" : " *")} subtitle={t("فاتورة أو عرض سعر أو صورة أو PDF. يمكن اختيار أكثر من ملف. لا يُرسل الطلب بدون مستند.")}>
        <input
          type="file"
          name="files"
          multiple
          accept="image/*,application/pdf,.doc,.docx,.xls,.xlsx"
          className="w-full rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 p-5 text-sm file:me-3 file:rounded-lg file:border-0 file:bg-brand file:px-4 file:py-2 file:font-semibold file:text-white"
        />
      </Card>
      <div className="flex flex-wrap justify-end gap-2">
        <button name="intent" value="draft" className={btnSecondaryCls}>{t("حفظ كمسودة")}</button>
        <button name="intent" value="submit" className={btnCls}>{t("حفظ وإرسال للمراجعة")}</button>
      </div>
    </form>
  );
}
