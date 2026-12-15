import { createClient } from "@/lib/supabase/server";
import { requirePerm } from "@/lib/auth";
import { getI18n } from "@/lib/i18n";
import { accLabel, loadGl, sp1, todayIso } from "@/lib/gl";
import { Card, Field, Flash, PageHeader, btnCls, btnSecondaryCls, inputCls } from "@/components/ui";
import { JournalLines } from "@/components/JournalForm";
import { createManualEntry } from "../../actions";

export default async function NewJournal({ searchParams }: PageProps<"/finance/journal/new">) {
  const ctx = await requirePerm("finance", "create");
  const sp = await searchParams;
  const { t, lang, locale } = await getI18n();
  const supabase = await createClient();
  const [gl, { data: ccs }, { data: emps }, { data: vehs }] = await Promise.all([
    loadGl(supabase),
    supabase.from("cost_centers").select("id, code, name_ar, name_en").eq("is_active", true).order("code"),
    supabase.from("employees").select("id, full_name_ar, full_name_en, employee_no").neq("status", "terminated").order("full_name_ar").limit(5000),
    supabase.from("vehicles").select("id, plate_no").neq("status", "returned").order("plate_no").limit(5000),
  ]);

  return (
    <div>
      <PageHeader module="finance" icon="journal" title={t("قيد يومية جديد")} subtitle={t("يجب أن يتساوى المدين مع الدائن قبل الإرسال")} />
      <Flash error={sp1(sp, "error") || undefined} />
      <form action={createManualEntry}>
        <Card title={t("رأس القيد")}>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
            <Field label={t("الشركة") + " *"}>
              <select name="company_id" required className={inputCls}>
                {ctx.companies.map((c) => (
                  <option key={c.id} value={c.id}>{lang === "en" ? c.name_en || c.name : c.name}</option>
                ))}
              </select>
            </Field>
            <Field label={t("التاريخ") + " *"}>
              <input type="date" name="entry_date" required defaultValue={todayIso()} className={inputCls} />
            </Field>
            <Field label={t("المرجع")}>
              <input name="reference" className={inputCls} />
            </Field>
            <Field label={t("المرفق")}>
              <input type="file" name="file" className={`${inputCls} py-2`} />
            </Field>
            <Field label={t("البيان") + " *"} className="md:col-span-4">
              <input name="description" required className={inputCls} />
            </Field>
          </div>
        </Card>
        <Card title={t("سطور القيد")}>
          <JournalLines
            locale={locale}
            accounts={gl.postable.map((a) => ({ value: a.id, label: `${a.code} · ${accLabel(a, lang)}` }))}
            costCenters={(ccs ?? []).map((c) => ({ value: c.id, label: `${c.code} · ${lang === "en" ? c.name_en || c.name_ar : c.name_ar}` }))}
            employees={(emps ?? []).map((e) => ({
              value: e.id,
              label: `${e.employee_no ? e.employee_no + " · " : ""}${lang === "en" ? e.full_name_en || e.full_name_ar : e.full_name_ar}`,
            }))}
            vehicles={(vehs ?? []).map((v) => ({ value: v.id, label: v.plate_no }))}
            labels={{
              account: t("الحساب"),
              debit: t("مدين"),
              credit: t("دائن"),
              desc: t("بيان السطر"),
              choose: t("اختر الحساب…"),
              add: t("إضافة سطر"),
              remove: t("حذف"),
              balanced: t("القيد متوازن"),
              diff: t("الفرق:"),
              dims: t("إظهار التوزيع التحليلي (مركز التكلفة، الموظف، السيارة)"),
              cc: t("مركز التكلفة"),
              employee: t("الموظف"),
              vehicle: t("السيارة"),
            }}
          />
        </Card>
        <div className="flex flex-wrap justify-end gap-2">
          <button name="intent" value="draft" className={btnSecondaryCls}>{t("حفظ كمسودة")}</button>
          <button name="intent" value="submit" className={btnCls}>{t("حفظ وإرسال للاعتماد")}</button>
        </div>
      </form>
    </div>
  );
}
