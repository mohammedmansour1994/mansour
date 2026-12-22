import { createClient } from "@/lib/supabase/server";
import { requireCap } from "@/lib/auth";
import { getI18n } from "@/lib/i18n";
import { CHART_COLORS } from "@/lib/theme";
import { JOB_TYPE_LABELS } from "@/lib/labels";
import { monthBounds, pickCompany, sp1 } from "@/lib/gl";
import { Card, Field, Flash, Kpi, PageHeader, btnCls, btnSecondaryCls, inputCls } from "@/components/ui";
import { SubmitButton } from "@/components/SubmitButton";
import { saveCostCenter } from "../../erp-actions";
import { FinanceFilters } from "@/components/FinanceFilters";
import { DataTable } from "@/components/DataTable";
import { Donut } from "@/components/Charts";

type R = { dim_id: string | null; revenue: number; expense: number };

/** Expenses (and revenue) by cost center and by department. */
export default async function CostCentersReport({ searchParams }: PageProps<"/finance/reports/cost-centers">) {
  const ctx = await requireCap("reports.view");
  const sp = await searchParams;
  const { t, lang, locale, money, date } = await getI18n();
  const supabase = await createClient();
  const company = pickCompany(sp, ctx.companies);
  const from = sp1(sp, "from") || `${new Date().getFullYear()}-01-01`;
  const to = sp1(sp, "to") || monthBounds().to;
  const [cc, dep, { data: centers }] = await Promise.all([
    supabase.rpc("gl_dimension_pnl", { p_company: company, p_from: from, p_to: to, p_dim: "cost_center" }),
    supabase.rpc("gl_dimension_pnl", { p_company: company, p_from: from, p_to: to, p_dim: "department" }),
    supabase.from("cost_centers").select("id, code, name_ar, name_en, is_active, company_id").order("code"),
  ]);
  const ccName = new Map((centers ?? []).map((c) => [c.id, `${c.code} · ${lang === "en" ? c.name_en || c.name_ar : c.name_ar}`]));
  const unassigned = t("غير محدد");
  const mk = (list: R[], name: (id: string | null) => string) =>
    list
      .map((r) => ({ id: r.dim_id ?? "", name: name(r.dim_id), revenue: Number(r.revenue), expense: Number(r.expense), net: Number(r.revenue) - Number(r.expense) }))
      .sort((a, b) => b.expense - a.expense);
  const ccRows = mk((cc.data ?? []) as R[], (id) => (id ? (ccName.get(id) ?? id) : unassigned));
  const depRows = mk((dep.data ?? []) as R[], (id) => (id ? t(JOB_TYPE_LABELS[id] ?? id) : t("مصروفات عامة (غير مرتبطة بموظف)")));
  const totalExp = ccRows.reduce((s, r) => s + r.expense, 0);
  const assigned = ccRows.filter((r) => r.id).reduce((s, r) => s + r.expense, 0);
  const donut = (rows: typeof ccRows) => rows.filter((r) => r.expense > 0).slice(0, 8).map((r) => ({ name: r.name, value: Math.round(r.expense) }));
  const cols = [
    { key: "name", label: t("البند"), bold: true },
    { key: "expense", label: t("المصروفات"), type: "money" as const },
    { key: "revenue", label: t("الإيرادات"), type: "money" as const },
    { key: "net", label: t("الصافي"), type: "money" as const },
  ];

  return (
    <div>
      <PageHeader module="finance" icon="costcenter" title={t("المصروفات حسب القسم ومركز التكلفة")} subtitle={`${date(from)} — ${date(to)}`} />
      <Flash ok={sp.ok ? t("تم الحفظ") : undefined} error={sp1(sp, "error") || undefined} />
      <FinanceFilters t={t} companies={ctx.companies} company={company} mode="range" values={{ from, to }} />
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Kpi module="finance" icon="receipt" label={t("إجمالي المصروفات")} value={money(totalExp)} />
        <Kpi module="finance" icon="costcenter" label={t("مراكز التكلفة النشطة")} value={ccRows.filter((r) => r.id).length} />
        <Kpi module="finance" icon="ok" label={t("نسبة المصروف الموزع على مراكز")} value={totalExp ? `${Math.round((assigned / totalExp) * 100)}%` : "—"} />
        <Kpi module="finance" icon="bad" label={t("مصروف بلا مركز تكلفة")} value={money(totalExp - assigned)} negative={totalExp - assigned > 0} />
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card title={t("حسب مركز التكلفة")}>
          <Donut data={donut(ccRows)} locale={locale} colors={CHART_COLORS} center={money(totalExp)} />
        </Card>
        <Card title={t("حسب القسم")}>
          <Donut data={donut(depRows)} locale={locale} colors={CHART_COLORS} />
        </Card>
      </div>
      <h2 className="mb-3 mt-2 text-lg font-semibold">{t("حسب مركز التكلفة")}</h2>
      <DataTable lang={lang} exportName="cost-centers" rows={ccRows} columns={cols} />
      <h2 className="mb-3 mt-8 text-lg font-semibold">{t("حسب القسم")}</h2>
      <DataTable lang={lang} exportName="departments" rows={depRows} columns={cols} />
      {ctx.can("finance", "edit") && (
        <Card className="mt-8 print:hidden" title={t("إدارة مراكز التكلفة")} subtitle={t("فرع أو قسم أو مشروع. اختاره في الفاتورة أو المصروف، ويظهر ربحه هنا")}>
          <ul className="divide-y divide-slate-100">
            {(centers ?? []).map((c) => (
              <li key={c.id} className="py-3">
                <form action={saveCostCenter} className="flex flex-wrap items-center gap-2">
                  <input type="hidden" name="id" value={c.id} />
                  <bdi className="num w-14 text-sm text-slate-500">{c.code}</bdi>
                  <input name="name_ar" required defaultValue={c.name_ar} aria-label={t("الاسم")} className={`${inputCls} min-w-40 flex-1`} />
                  <input name="name_en" dir="ltr" defaultValue={c.name_en ?? ""} aria-label={t("الاسم بالإنجليزية")} placeholder="English" className={`${inputCls} min-w-40 flex-1`} />
                  <label className="flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" name="is_active" value="1" defaultChecked={c.is_active} className="h-4 w-4" /> {t("مفعّل")}</label>
                  <SubmitButton className={btnSecondaryCls}>{t("حفظ")}</SubmitButton>
                </form>
              </li>
            ))}
          </ul>
          <form action={saveCostCenter} className="mt-4 grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-4 md:grid-cols-4 md:items-end">
            <input type="hidden" name="is_active" value="1" />
            <Field label={t("الرمز") + " *"}><input name="code" required dir="ltr" className={inputCls} /></Field>
            <Field label={t("الاسم") + " *"}><input name="name_ar" required className={inputCls} /></Field>
            <Field label={t("الاسم بالإنجليزية")}><input name="name_en" dir="ltr" className={inputCls} /></Field>
            <SubmitButton className={`${btnCls} h-11 justify-center`}>{t("إضافة مركز تكلفة")}</SubmitButton>
          </form>
        </Card>
      )}
    </div>
  );
}
