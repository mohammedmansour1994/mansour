import { createClient } from "@/lib/supabase/server";
import { requirePerm } from "@/lib/auth";
import { getI18n } from "@/lib/i18n";
import { accLabel, accountTotals, loadGl, monthBounds, naturalBalance, sp1 } from "@/lib/gl";
import { Card, Flash, Kpi, PageHeader, btnCls, btnSecondaryCls } from "@/components/ui";
import { FinanceFilters } from "@/components/FinanceFilters";
import { SubmitButton } from "@/components/SubmitButton";
import { copyBudget, saveBudget } from "../actions";

export default async function BudgetPage({ searchParams }: PageProps<"/finance/budget">) {
  const ctx = await requirePerm("finance", "view");
  const sp = await searchParams;
  const { t, lang, money } = await getI18n();
  const supabase = await createClient();
  const company = ctx.companies.some((c) => c.id === sp1(sp, "company")) ? sp1(sp, "company") : ctx.companies[0]?.id;
  const mb = monthBounds(sp1(sp, "month"));
  const [gl, actual, { data: budgets }] = await Promise.all([
    loadGl(supabase),
    accountTotals(supabase, company ?? null, mb.from, mb.to),
    supabase.from("budgets").select("account_id, amount").eq("company_id", company).eq("year", mb.year).eq("month", mb.month),
  ]);
  const bmap = new Map((budgets ?? []).map((b) => [b.account_id, Number(b.amount)]));
  const canEdit = ctx.can("finance", "edit");
  const lines = gl.postable
    .filter((a) => a.type === "expense" || a.type === "revenue")
    .map((a) => {
      const x = actual.get(a.id);
      return { a, budget: bmap.get(a.id) ?? 0, actual: x ? naturalBalance(a.type, x.debit, x.credit) : 0 };
    });
  const totB = lines.filter((l) => l.a.type === "expense").reduce((s, l) => s + l.budget, 0);
  const totA = lines.filter((l) => l.a.type === "expense").reduce((s, l) => s + l.actual, 0);
  const over = lines.filter((l) => l.a.type === "expense" && l.budget > 0 && l.actual > l.budget).length;

  const section = (type: "expense" | "revenue", title: string) => (
    <Card title={title} pad={false}>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="border-y border-slate-200 bg-slate-50/80 text-xs text-slate-500">
            <tr>
              <th className="px-4 py-3 text-start">{t("البند")}</th>
              <th className="w-44 px-4 py-3 text-start">{t("الموازنة")}</th>
              <th className="px-4 py-3 text-end">{t("الفعلي")}</th>
              <th className="px-4 py-3 text-end">{t("الانحراف")}</th>
              <th className="w-40 px-4 py-3">{t("الاستهلاك")}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {lines
              .filter((l) => l.a.type === type)
              .map(({ a, budget, actual }) => {
                const pct = budget ? Math.round((actual / budget) * 100) : 0;
                const bad = type === "expense" ? actual > budget && budget > 0 : actual < budget;
                const variance = type === "expense" ? budget - actual : actual - budget;
                return (
                  <tr key={a.id}>
                    <td className="px-4 py-2.5"><span className="num me-2 text-slate-400">{a.code}</span>{accLabel(a, lang)}</td>
                    <td className="px-4 py-2">
                      {canEdit ? (
                        <input name={`b_${a.id}`} defaultValue={budget || ""} inputMode="decimal" placeholder="0" className="num h-9 w-full rounded-lg border border-slate-200 px-2.5 outline-none focus:border-brand" />
                      ) : (
                        <span className="num">{money(budget)}</span>
                      )}
                    </td>
                    <td className="num px-4 py-2.5 text-end">{actual ? money(actual) : "—"}</td>
                    <td className={`num px-4 py-2.5 text-end ${budget ? (variance < 0 ? "text-coral" : "text-emerald-600") : "text-slate-300"}`}>
                      {budget ? money(variance) : "—"}
                    </td>
                    <td className="px-4 py-2.5">
                      {budget > 0 && (
                        <div className="flex items-center gap-2">
                          <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
                            <div className={`h-full rounded-full ${bad ? "bg-coral" : "bg-brand"}`} style={{ width: `${Math.min(100, pct)}%` }} />
                          </div>
                          <span className="num w-10 text-xs text-slate-500">{pct}%</span>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
          </tbody>
        </table>
      </div>
    </Card>
  );

  return (
    <div>
      <PageHeader module="finance" icon="budget" title={t("الموازنة التقديرية")} subtitle={t("موازنة شهرية لكل بند ومقارنتها بالفعلي")} actions={<a href={`/finance/budget/analysis?company=${company}&year=${mb.year}`} className={btnCls}>{t("الموازنة المتوقعة وتحليل الانحراف")}</a>} />
      <Flash ok={sp1(sp, "ok") || undefined} error={sp1(sp, "error") || undefined} />
      <FinanceFilters
        t={t}
        companies={ctx.companies.length > 1 ? ctx.companies : []}
        company={company ?? null}
        mode="month"
        values={{ month: mb.ym }}
        extra={ctx.companies.length > 1 ? undefined : <input type="hidden" name="company" value={company} />}
      />
      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Kpi module="finance" icon="budget" label={t("موازنة المصروفات")} value={money(totB)} />
        <Kpi module="finance" icon="receipt" label={t("المصروف الفعلي")} value={money(totA)} negative={totB > 0 && totA > totB} />
        <Kpi module="finance" icon="bad" label={t("بنود تجاوزت الموازنة")} value={over} negative={over > 0} />
      </div>
      <form action={saveBudget}>
        <input type="hidden" name="company_id" value={company} />
        <input type="hidden" name="year" value={mb.year} />
        <input type="hidden" name="month" value={mb.month} />
        {section("expense", t("المصروفات"))}
        {section("revenue", t("الإيرادات المستهدفة"))}
        {canEdit && (
          <div className="flex flex-wrap justify-end gap-2">
            <SubmitButton className={btnCls}>{t("حفظ الموازنة")}</SubmitButton>
          </div>
        )}
      </form>
      {canEdit && (
        <form action={copyBudget} className="mt-3 flex justify-end">
          <input type="hidden" name="company_id" value={company} />
          <input type="hidden" name="year" value={mb.year} />
          <input type="hidden" name="month" value={mb.month} />
          <button className={btnSecondaryCls}>{t("نسخ موازنة الشهر السابق")}</button>
        </form>
      )}
    </div>
  );
}
