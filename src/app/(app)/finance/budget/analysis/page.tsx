import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { requirePerm } from "@/lib/auth";
import { getI18n } from "@/lib/i18n";
import { accLabel, accountTotals, isoDate, loadGl, naturalBalance, sp1, type GlAccount, type Totals } from "@/lib/gl";
import { Card, Flash, Kpi, PageHeader, btnSecondaryCls } from "@/components/ui";
import { FinanceFilters } from "@/components/FinanceFilters";
import { ForecastChart } from "@/components/Charts";
import { PrintButton } from "@/components/PrintButton";
import { SubmitButton } from "@/components/SubmitButton";
import { forecastBudget } from "../../actions";

type Kind = "expense" | "revenue";

export default async function BudgetAnalysisPage({ searchParams }: PageProps<"/finance/budget/analysis">) {
  const ctx = await requirePerm("finance", "view");
  const sp = await searchParams;
  const { t, lang, locale, money } = await getI18n();
  const supabase = await createClient();
  const company = ctx.companies.some((c) => c.id === sp1(sp, "company")) ? sp1(sp, "company") : ctx.companies[0]?.id;
  const today = new Date();
  const year = Number(sp1(sp, "year")) || today.getFullYear();
  const curY = today.getFullYear();
  const curM = today.getMonth() + 1;
  // where "now" sits inside the chosen year: months before it are closed, after it are forecast
  const nowIdx = year < curY ? 13 : year > curY ? 0 : curM;
  const monthRange = (y: number, m: number) => ({ from: isoDate(new Date(y, m - 1, 1)), to: isoDate(new Date(y, m, 0)) });

  // the last three closed months before today drive the run-rate forecast
  const runMonths = [1, 2, 3].map((k) => new Date(curY, curM - 1 - k, 1));
  const [gl, { data: budgets }, monthly, run] = await Promise.all([
    loadGl(supabase),
    supabase.from("budgets").select("account_id, month, amount").eq("company_id", company).eq("year", year),
    Promise.all(Array.from({ length: 12 }, (_, i) => (i + 1 <= Math.max(nowIdx, 0) || nowIdx === 13 ? accountTotals(supabase, company ?? null, monthRange(year, i + 1).from, monthRange(year, i + 1).to) : Promise.resolve(new Map() as Totals)))),
    Promise.all(runMonths.map((d) => accountTotals(supabase, company ?? null, monthRange(d.getFullYear(), d.getMonth() + 1).from, monthRange(d.getFullYear(), d.getMonth() + 1).to))),
  ]);

  const accts = gl.postable.filter((a) => a.type === "expense" || a.type === "revenue");
  const val = (tot: Totals, a: GlAccount) => {
    const x = tot.get(a.id);
    return x ? naturalBalance(a.type, x.debit, x.credit) : 0;
  };
  const bud = new Map<string, number>();
  for (const b of budgets ?? []) bud.set(`${b.account_id}|${b.month}`, Number(b.amount));
  const daysIn = new Date(curY, curM, 0).getDate();
  const dayFrac = Math.min(1, today.getDate() / daysIn);

  // per account and month: budget, actual (closed / current), forecast (current / future)
  type Cell = { budget: number; actual: number | null; forecast: number | null };
  const grid = new Map<string, Cell[]>();
  for (const a of accts) {
    const runRate = run.reduce((s, tot) => s + val(tot, a), 0) / 3;
    grid.set(
      a.id,
      Array.from({ length: 12 }, (_, i) => {
        const m = i + 1;
        const budget = bud.get(`${a.id}|${m}`) ?? 0;
        if (m < nowIdx || nowIdx === 13) return { budget, actual: val(monthly[i], a), forecast: null };
        if (m === nowIdx) {
          const mtd = val(monthly[i], a);
          return { budget, actual: mtd, forecast: Math.max(mtd, dayFrac > 0 ? mtd / dayFrac : mtd) };
        }
        return { budget, actual: null, forecast: budget > 0 ? budget : runRate };
      }),
    );
  }
  const expected = (c: Cell) => c.forecast ?? c.actual ?? 0;

  const monthName = (m: number) => new Date(year, m - 1, 1).toLocaleDateString(locale, { month: "short" });
  const sumKind = (kind: Kind, m: number, pick: (c: Cell) => number | null) => {
    let s = 0;
    let any = false;
    for (const a of accts)
      if (a.type === kind) {
        const v = pick(grid.get(a.id)![m - 1]);
        if (v != null) {
          s += v;
          any = true;
        }
      }
    return any ? s : null;
  };
  const months = Array.from({ length: 12 }, (_, i) => {
    const m = i + 1;
    const eb = sumKind("expense", m, (c) => c.budget) ?? 0;
    const ea = sumKind("expense", m, (c) => c.actual);
    const ef = sumKind("expense", m, (c) => c.forecast);
    const rb = sumKind("revenue", m, (c) => c.budget) ?? 0;
    const ra = sumKind("revenue", m, (c) => c.actual);
    const rf = sumKind("revenue", m, (c) => c.forecast);
    const eExp = ef ?? ea ?? 0;
    const rExp = rf ?? ra ?? 0;
    return { m, eb, ea, ef, eExp, rb, ra, rf, rExp, closed: m < nowIdx || nowIdx === 13, current: m === nowIdx };
  });

  const yearBudgetE = months.reduce((s, x) => s + x.eb, 0);
  const yearBudgetR = months.reduce((s, x) => s + x.rb, 0);
  const ytdE = months.filter((x) => x.closed || x.current).reduce((s, x) => s + (x.ea ?? 0), 0);
  const projE = months.reduce((s, x) => s + x.eExp, 0);
  const projR = months.reduce((s, x) => s + x.rExp, 0);
  const projVarE = yearBudgetE - projE;

  // account-level variance for the year
  const rows = accts
    .map((a) => {
      const cells = grid.get(a.id)!;
      const budgetY = cells.reduce((s, c) => s + c.budget, 0);
      const ytdB = cells.filter((_, i) => i + 1 < nowIdx || nowIdx === 13).reduce((s, c) => s + c.budget, 0);
      const ytdA = cells.filter((_, i) => i + 1 < nowIdx || nowIdx === 13).reduce((s, c) => s + (c.actual ?? 0), 0);
      const proj = cells.reduce((s, c) => s + expected(c), 0);
      const sign = a.type === "expense" ? 1 : -1; // positive variance is always "good"
      const ytdVar = sign * (ytdB - ytdA);
      const projVar = sign * (budgetY - proj);
      return { a, budgetY, ytdB, ytdA, ytdVar, proj, projVar, pct: ytdB ? (ytdA / ytdB) * 100 - 100 : null };
    })
    .filter((r) => r.budgetY || r.ytdA || r.proj)
    .sort((x, y) => x.projVar - y.projVar);
  const overruns = rows.filter((r) => r.a.type === "expense" && r.projVar < 0).slice(0, 5);

  const status = (v: number, budget: number) => {
    if (!budget) return { label: t("بدون موازنة"), cls: "bg-slate-100 text-slate-600 ring-slate-200" };
    const p = Math.abs(v) / budget;
    if (v < 0 && p > 0.1) return { label: t("تجاوز كبير"), cls: "bg-rose-50 text-rose-700 ring-rose-200" };
    if (v < 0) return { label: t("تجاوز بسيط"), cls: "bg-amber-50 text-amber-700 ring-amber-200" };
    return { label: t("ضمن الموازنة"), cls: "bg-emerald-50 text-emerald-700 ring-emerald-200" };
  };
  const canEdit = ctx.can("finance", "edit");
  const m2 = (v: number | null) => (v == null ? "—" : money(v));

  return (
    <div>
      <PageHeader
        module="finance"
        icon="budget"
        title={t("الموازنة المتوقعة وتحليل الانحراف")}
        subtitle={t("الموازنة مقابل الفعلي لكل شهر، مع توقع باقي السنة")}
        actions={
          <>
            <Link href={`/finance/budget?company=${company}`} className={btnSecondaryCls}>{t("إدخال الموازنة الشهرية")}</Link>
            <PrintButton label={t("طباعة")} />
          </>
        }
      />
      <Flash ok={sp1(sp, "ok") || undefined} error={sp1(sp, "error") || undefined} />
      <FinanceFilters
        t={t}
        companies={ctx.companies.length > 1 ? ctx.companies : []}
        company={company ?? null}
        mode="year"
        values={{ year }}
        extra={ctx.companies.length > 1 ? undefined : <input type="hidden" name="company" value={company} />}
      />

      <div className="stagger mb-6 grid grid-cols-2 gap-4 xl:grid-cols-4">
        <Kpi module="finance" icon="budget" label={t("موازنة المصروفات للسنة")} value={money(yearBudgetE)} />
        <Kpi module="finance" icon="receipt" label={t("المصروف الفعلي حتى الآن")} value={money(ytdE)} />
        <Kpi module="finance" icon="income" label={t("المصروف المتوقع لنهاية السنة")} value={money(projE)} negative={yearBudgetE > 0 && projE > yearBudgetE} />
        <Kpi
          module="finance"
          icon={projVarE >= 0 ? "ok" : "bad"}
          label={t("الانحراف المتوقع (وفر / تجاوز)")}
          value={money(projVarE)}
          negative={projVarE < 0}
          delta={yearBudgetE ? { text: `${Math.round((projVarE / yearBudgetE) * 100)}%`, up: projVarE >= 0, good: projVarE >= 0 } : undefined}
        />
        <Kpi module="finance" icon="money" label={t("الإيراد المتوقع للسنة")} value={money(projR)} />
        <Kpi module="finance" icon="budget" label={t("الإيراد المستهدف")} value={money(yearBudgetR)} />
        <Kpi module="finance" icon="income" label={t("صافي الربح المتوقع")} value={money(projR - projE)} negative={projR - projE < 0} />
        <Kpi module="finance" icon="bad" label={t("بنود متوقع تجاوزها")} value={rows.filter((r) => r.a.type === "expense" && r.projVar < 0).length} negative={overruns.length > 0} />
      </div>

      <Card className="print:hidden" title={t("المصروفات شهرياً: الموازنة والفعلي والمتوقع")} subtitle={t("الأشهر القادمة متوقعة من الموازنة، أو من متوسط آخر 3 أشهر إن لم توجد موازنة")}>
        <ForecastChart
          rtl={lang === "ar"}
          locale={locale}
          data={months.map((x) => ({
            label: monthName(x.m),
            budget: Math.round(x.eb),
            actual: x.closed ? Math.round(x.ea ?? 0) : x.current ? Math.round(x.ea ?? 0) : null,
            forecast: x.closed ? null : Math.round(x.ef ?? 0),
            variance: x.eb ? Math.round(x.eb - x.eExp) : null,
          }))}
          labels={{ budget: t("الموازنة"), actual: t("الفعلي"), forecast: t("المتوقع"), variance: t("الانحراف") }}
        />
      </Card>

      <Card title={t("تحليل الانحراف الشهري")} pad={false}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-sm">
            <thead className="text-xs text-slate-500">
              <tr>
                <th className="px-4 py-3 text-start">{t("الشهر")}</th>
                <th className="px-4 py-3 text-end">{t("موازنة المصروف")}</th>
                <th className="px-4 py-3 text-end">{t("الفعلي / المتوقع")}</th>
                <th className="px-4 py-3 text-end">{t("الانحراف")}</th>
                <th className="px-4 py-3 text-end">{t("الإيراد المستهدف")}</th>
                <th className="px-4 py-3 text-end">{t("الفعلي / المتوقع")}</th>
                <th className="px-4 py-3 text-end">{t("الربح")}</th>
                <th className="px-4 py-3 text-start">{t("الحالة")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {months.map((x) => {
                const v = x.eb - x.eExp;
                const st = status(v, x.eb);
                return (
                  <tr key={x.m} className={x.current ? "bg-amber-50/40" : ""}>
                    <td className="px-4 py-2.5 font-semibold text-slate-800">
                      {monthName(x.m)}
                      {x.current && <span className="ms-2 rounded-full bg-gold/20 px-2 py-0.5 text-[10.5px] text-amber-700">{t("الشهر الحالي")}</span>}
                      {!x.closed && !x.current && <span className="ms-2 text-[10.5px] text-slate-400">{t("متوقع")}</span>}
                    </td>
                    <td className="num px-4 py-2.5 text-end">{m2(x.eb || null)}</td>
                    <td className={`num px-4 py-2.5 text-end ${x.closed ? "" : "italic text-amber-700"}`}>{m2(x.eExp)}</td>
                    <td className={`num px-4 py-2.5 text-end font-semibold ${x.eb ? (v < 0 ? "text-coral" : "text-emerald-600") : "text-slate-300"}`}>{x.eb ? money(v) : "—"}</td>
                    <td className="num px-4 py-2.5 text-end">{m2(x.rb || null)}</td>
                    <td className={`num px-4 py-2.5 text-end ${x.closed ? "" : "italic text-amber-700"}`}>{m2(x.rExp)}</td>
                    <td className={`num px-4 py-2.5 text-end font-semibold ${x.rExp - x.eExp < 0 ? "text-coral" : "text-slate-900"}`}>{money(x.rExp - x.eExp)}</td>
                    <td className="px-4 py-2.5"><span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ${st.cls}`}>{st.label}</span></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      {overruns.length > 0 && (
        <div className="mb-6 rounded-3xl bg-rose-50 p-5 ring-1 ring-rose-200">
          <div className="mb-2 font-bold text-rose-800">{t("أكبر البنود المتوقع تجاوزها للموازنة")}</div>
          <ul className="grid gap-2 text-sm text-rose-800 md:grid-cols-2">
            {overruns.map((r) => (
              <li key={r.a.id} className="flex items-center justify-between gap-3 rounded-xl bg-white/70 px-3 py-2">
                <span>{accLabel(r.a, lang)}</span>
                <span className="num font-bold">{money(r.projVar)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <Card title={t("الانحراف حسب البند للسنة")} subtitle={t("القيمة الموجبة وفر، والسالبة تجاوز")} pad={false}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-sm">
            <thead className="text-xs text-slate-500">
              <tr>
                <th className="px-4 py-3 text-start">{t("البند")}</th>
                <th className="px-4 py-3 text-end">{t("موازنة السنة")}</th>
                <th className="px-4 py-3 text-end">{t("موازنة حتى الآن")}</th>
                <th className="px-4 py-3 text-end">{t("الفعلي حتى الآن")}</th>
                <th className="px-4 py-3 text-end">{t("الانحراف حتى الآن")}</th>
                <th className="px-4 py-3 text-end">{t("المتوقع لنهاية السنة")}</th>
                <th className="px-4 py-3 text-end">{t("الانحراف المتوقع")}</th>
                <th className="px-4 py-3 text-start">{t("الحالة")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((r) => {
                const st = status(r.projVar, r.budgetY);
                return (
                  <tr key={r.a.id}>
                    <td className="px-4 py-2.5">
                      <span className="num me-2 text-slate-400">{r.a.code}</span>
                      {accLabel(r.a, lang)}
                      <span className={`ms-2 rounded px-1.5 text-[10px] ${r.a.type === "revenue" ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"}`}>{r.a.type === "revenue" ? t("إيراد") : t("مصروف")}</span>
                    </td>
                    <td className="num px-4 py-2.5 text-end">{m2(r.budgetY || null)}</td>
                    <td className="num px-4 py-2.5 text-end">{m2(r.ytdB || null)}</td>
                    <td className="num px-4 py-2.5 text-end">{money(r.ytdA)}</td>
                    <td className={`num px-4 py-2.5 text-end ${r.ytdB ? (r.ytdVar < 0 ? "text-coral" : "text-emerald-600") : "text-slate-300"}`}>{r.ytdB ? money(r.ytdVar) : "—"}</td>
                    <td className="num px-4 py-2.5 text-end">{money(r.proj)}</td>
                    <td className={`num px-4 py-2.5 text-end font-semibold ${r.budgetY ? (r.projVar < 0 ? "text-coral" : "text-emerald-600") : "text-slate-300"}`}>{r.budgetY ? money(r.projVar) : "—"}</td>
                    <td className="px-4 py-2.5"><span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ${st.cls}`}>{st.label}</span></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      {canEdit && nowIdx <= 12 && (
        <form action={forecastBudget} className="card flex flex-wrap items-center justify-between gap-3 p-5 print:hidden">
          <input type="hidden" name="company_id" value={company} />
          <input type="hidden" name="year" value={year} />
          <div>
            <div className="font-bold text-slate-900">{t("توليد موازنة متوقعة للأشهر القادمة")}</div>
            <div className="text-sm text-slate-500">{t("يملأ البنود التي ليس لها موازنة بمتوسط الفعلي لآخر 3 أشهر. لا يغيّر الموازنات التي أدخلتها.")}</div>
          </div>
          <SubmitButton>{t("توليد الموازنة المتوقعة")}</SubmitButton>
        </form>
      )}
    </div>
  );
}
