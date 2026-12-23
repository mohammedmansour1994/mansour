import { PaySource } from "@/components/PaySource";
import { createClient } from "@/lib/supabase/server";
import { requirePerm } from "@/lib/auth";
import { getI18n } from "@/lib/i18n";
import { accLabel, loadGl, sp1, todayIso } from "@/lib/gl";
import { Card, Field, Flash, PageHeader, inputCls, btnCls } from "@/components/ui";
import { SubmitButton } from "@/components/SubmitButton";
import { createQuickEntry } from "../actions";

export default async function QuickEntryPage({ searchParams }: PageProps<"/finance/expense">) {
  const ctx = await requirePerm("finance", "create");
  const sp = await searchParams;
  const { t, lang } = await getI18n();
  const supabase = await createClient();
  const kind = sp1(sp, "kind") === "revenue" ? "revenue" : "expense";

  const [gl, { data: ccs }, { data: emps }, { data: vehs }, { data: groups }] = await Promise.all([
    loadGl(supabase),
    supabase.from("cost_centers").select("id, code, name_ar, name_en").eq("is_active", true).order("code"),
    supabase.from("employees").select("id, full_name_ar, full_name_en, employee_no").neq("status", "terminated").order("full_name_ar").limit(5000),
    supabase.from("vehicles").select("id, plate_no").neq("status", "returned").order("plate_no").limit(5000),
    supabase.from("driver_groups").select("id, name").order("name"),
  ]);

  const main = gl.postable.filter((a) => a.type === kind);
  const counters = gl.postable.filter((a) => a.type === "asset" || a.type === "liability");
  const cash = counters.filter((a) => a.is_cash);
  const opt = (a: (typeof gl.all)[number]) => `${a.code} · ${accLabel(a, lang)}`;
  const tab = (k: string, label: string, icon: string) => (
    <a
      href={`/finance/expense?kind=${k}`}
      className={`flex-1 rounded-xl px-4 py-2.5 text-center text-sm font-semibold transition ${
        kind === k ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-800"
      }`}
    >
      {icon} {label}
    </a>
  );

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader
        module="finance"
        icon="receipt"
        title={t("تسجيل مصروف / إيراد")}
        subtitle={t("ينزل في الحسابات على طول، من غير اعتماد")}
      />
      <Flash error={sp1(sp, "error") || undefined} />
      <div className="mb-5 flex gap-1 rounded-2xl bg-slate-100 p-1">
        {tab("expense", t("مصروف"), "↓")}
        {tab("revenue", t("إيراد"), "↑")}
      </div>

      <form action={createQuickEntry}>
        <input type="hidden" name="kind" value={kind} />
        <Card title={t("البيانات الأساسية")}>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Field label={t("الشركة") + " *"}>
              <select name="company_id" required className={inputCls} defaultValue={ctx.companies[0]?.id}>
                {ctx.companies.map((c) => (
                  <option key={c.id} value={c.id}>{lang === "en" ? c.name_en || c.name : c.name}</option>
                ))}
              </select>
            </Field>
            <Field label={t("التاريخ") + " *"}>
              <input type="date" name="entry_date" required defaultValue={todayIso()} className={inputCls} />
            </Field>
            <Field label={(kind === "expense" ? t("بند المصروف") : t("نوع الإيراد")) + " *"}>
              <select name="account_id" required className={inputCls}>
                <option value="">{t("اختر…")}</option>
                {main.map((a) => (
                  <option key={a.id} value={a.id}>{opt(a)}</option>
                ))}
              </select>
            </Field>
            <Field label={t("المبلغ (د.ك)") + " *"}>
              <input name="amount" required inputMode="decimal" placeholder="0.000" className={`${inputCls} num text-lg font-semibold`} />
            </Field>
            <Field label={(kind === "expense" ? t("دُفع من") : t("استُلم في / مستحق على")) + " *"}>
              {kind === "expense" ? (
                <PaySource name="counter_account_id" accounts={cash} others={counters.filter((a) => !a.is_cash)} />
              ) : (
                <select name="counter_account_id" required className={inputCls} defaultValue={gl.byCode.get("1131")?.id}>
                  {counters.map((a) => (
                    <option key={a.id} value={a.id}>{opt(a)}</option>
                  ))}
                </select>
              )}
            </Field>
            <Field label={t("رقم المرجع / الفاتورة")}>
              <input name="reference" className={inputCls} />
            </Field>
            <Field label={t("البيان") + " *"} className="md:col-span-2">
              <input name="description" required className={inputCls} placeholder={t("مثال: تعبئة بترول لسيارات المجموعة أ")} />
            </Field>
          </div>
        </Card>

        <Card title={t("التوزيع التحليلي (اختياري)")} subtitle={t("لربط المبلغ بسائق أو سيارة أو مجموعة أو مركز تكلفة لحساب الربحية")}>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Field label={t("مركز التكلفة")}>
              <select name="cost_center_id" className={inputCls}>
                <option value="">—</option>
                {(ccs ?? []).map((c) => (
                  <option key={c.id} value={c.id}>{c.code} · {lang === "en" ? c.name_en || c.name_ar : c.name_ar}</option>
                ))}
              </select>
            </Field>
            <Field label={t("الموظف / السائق")}>
              <select name="employee_id" className={inputCls}>
                <option value="">—</option>
                {(emps ?? []).map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.employee_no ? `${e.employee_no} · ` : ""}{lang === "en" ? e.full_name_en || e.full_name_ar : e.full_name_ar}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={t("السيارة")}>
              <select name="vehicle_id" className={inputCls}>
                <option value="">—</option>
                {(vehs ?? []).map((v) => (
                  <option key={v.id} value={v.id}>{v.plate_no}</option>
                ))}
              </select>
            </Field>
            <Field label={t("المجموعة")}>
              <select name="group_id" className={inputCls}>
                <option value="">—</option>
                {(groups ?? []).map((g) => (
                  <option key={g.id} value={g.id}>{g.name}</option>
                ))}
              </select>
            </Field>
            <Field label={t("المنصة")}>
              <select name="platform" className={inputCls}>
                <option value="">—</option>
                <option value="talabat">{t("طلبات")}</option>
                <option value="keeta">{t("كيتا")}</option>
                <option value="other">{t("أخرى")}</option>
              </select>
            </Field>
            <Field label={t("المرفق (فاتورة / إيصال)")}>
              <input type="file" name="file" className={`${inputCls} py-2`} />
            </Field>
          </div>
        </Card>

        <div className="flex justify-end">
          <SubmitButton className={btnCls}>{t("حفظ وتسجيل")}</SubmitButton>
        </div>
      </form>
    </div>
  );
}
