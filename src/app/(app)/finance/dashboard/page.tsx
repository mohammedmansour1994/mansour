import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { requirePerm } from "@/lib/auth";
import { getI18n } from "@/lib/i18n";
import { partyAging, sumOf, type OpenInvoice } from "@/lib/invoices";
import { CHART_COLORS } from "@/lib/theme";
import {
  STATUS_BADGES, accLabel, accountTotals, monthlyTotals, byGroup, lastMonths, loadGl, monthBounds, naturalBalance, pickCompany, sp1, sumType, todayIso, topGroup,
} from "@/lib/gl";
import { Badge, ButtonLink, Card, Flash, Kpi, PageHeader } from "@/components/ui";
import { FinanceFilters } from "@/components/FinanceFilters";
import { BudgetBars, Donut, TrendChart } from "@/components/Charts";

export default async function FinanceDashboard({ searchParams }: PageProps<"/finance/dashboard">) {
  const ctx = await requirePerm("finance", "view");
  const sp = await searchParams;
  const { t, lang, locale, money, date } = await getI18n();
  const supabase = await createClient();
  const company = pickCompany(sp, ctx.companies);
  const mb = monthBounds(sp1(sp, "month"));
  const months = lastMonths(6, mb.ym);

  const today = todayIso();
  const [gl, trendTotals, asOf, pending, budgetRows, ar, ap, dueIn, dueOut] = await Promise.all([
    loadGl(supabase),
    monthlyTotals(supabase, company, months),
    accountTotals(supabase, company, null, mb.to),
    (() => {
      let q = supabase
        .from("journal_entries")
        .select("id, entry_no, entry_date, description, total, status, approved_levels, required_levels")
        .in("status", ["submitted", "approved"])
        .order("entry_date", { ascending: false })
        .limit(8);
      if (company) q = q.eq("company_id", company);
      return q;
    })(),
    (() => {
      let q = supabase.from("budgets").select("account_id, amount").eq("year", mb.year).eq("month", mb.month);
      if (company) q = q.eq("company_id", company);
      return q;
    })(),
    partyAging(supabase, ctx.company?.id, "sales", today),
    partyAging(supabase, ctx.company?.id, "purchase", today),
    supabase.rpc("invoice_open", { p_company: ctx.company?.id, p_direction: "sales" }).limit(5),
    supabase.rpc("invoice_open", { p_company: ctx.company?.id, p_direction: "purchase" }).limit(5),
  ]);

  const cur = trendTotals[trendTotals.length - 1];
  const prevT = trendTotals[trendTotals.length - 2];
  const rev = sumType(gl, cur, "revenue");
  const exp = sumType(gl, cur, "expense");
  const profit = rev - exp;
  const pRev = sumType(gl, prevT, "revenue");
  const pExp = sumType(gl, prevT, "expense");
  const pct = (a: number, b: number) => (b ? Math.round(((a - b) / Math.abs(b)) * 100) : 0);

  let cash = 0;
  for (const a of gl.all.filter((x) => x.is_cash)) {
    const x = asOf.get(a.id);
    if (x) cash += naturalBalance("asset", x.debit, x.credit);
  }
  const due = ([["sales", dueIn.data], ["purchase", dueOut.data]] as const).flatMap(([dir, l]) => ((l ?? []) as OpenInvoice[]).map((i) => ({ ...i, dir })));
  due.sort((a, b) => (a.due_date ?? a.invoice_date).localeCompare(b.due_date ?? b.invoice_date));
  const { data: dueParties } = due.length ? await supabase.from("parties").select("id, name, name_en").in("id", due.map((d) => d.party_id)) : { data: [] };
  const partyName = new Map((dueParties ?? []).map((p) => [p.id, lang === "en" ? p.name_en || p.name : p.name]));
  const lateIn = sumOf(ar, "late_count"), lateOut = sumOf(ap, "late_count");

  const trend = months.map((m, i) => {
    const r = sumType(gl, trendTotals[i], "revenue");
    const e = sumType(gl, trendTotals[i], "expense");
    return {
      label: new Date(m.year, m.month - 1, 1).toLocaleDateString(locale, { month: "short" }),
      revenue: Math.round(r),
      expense: Math.round(e),
      profit: Math.round(r - e),
    };
  });

  const expGroups = byGroup(gl, cur, "expense");
  const donut = expGroups.slice(0, 7).map((g) => ({ name: accLabel(g.acc, lang), value: Math.round(g.value) }));
  const rest = expGroups.slice(7).reduce((s, g) => s + g.value, 0);
  if (rest > 0) donut.push({ name: t("أخرى"), value: Math.round(rest) });
  const revDonut = byGroup(gl, cur, "revenue").map((g) => ({ name: accLabel(g.acc, lang), value: Math.round(g.value) }));

  // Budget vs actual by expense group
  const budgetByGroup = new Map<string, number>();
  for (const b of budgetRows.data ?? []) {
    const a = gl.byId.get(b.account_id);
    if (!a || a.type !== "expense") continue;
    const g = topGroup(gl, a);
    budgetByGroup.set(g.id, (budgetByGroup.get(g.id) ?? 0) + Number(b.amount));
  }
  const totalBudget = [...budgetByGroup.values()].reduce((s, v) => s + v, 0);
  const bars = [...new Set([...budgetByGroup.keys(), ...expGroups.map((g) => g.acc.id)])]
    .map((id) => ({
      name: accLabel(gl.byId.get(id), lang),
      actual: Math.round(expGroups.find((g) => g.acc.id === id)?.value ?? 0),
      budget: Math.round(budgetByGroup.get(id) ?? 0),
    }))
    .sort((a, b) => Math.max(b.actual, b.budget) - Math.max(a.actual, a.budget))
    .slice(0, 10);

  const pend = pending.data ?? [];
  const monthName = new Date(mb.year, mb.month - 1, 1).toLocaleDateString(locale, { month: "long", year: "numeric" });

  return (
    <div>
      <PageHeader
        module="finance"
        icon="finance"
        title={t("لوحة المالية")}
        subtitle={`${t("نظرة شاملة على الأداء المالي")} · ${monthName}`}
        actions={
          ctx.can("finance", "create") && (
            <>
              <ButtonLink href="/finance/invoices/new?dir=purchase" variant="secondary" icon="plus">{t("فاتورة مورد")}</ButtonLink>
              <ButtonLink href="/finance/invoices/new?dir=sales" icon="plus">{t("فاتورة عميل")}</ButtonLink>
            </>
          )
        }
      />
      <Flash ok={sp.ok ? t("تم الحفظ") : undefined} error={sp1(sp, "error") || undefined} />
      <FinanceFilters t={t} companies={ctx.companies} company={company} mode="month" values={{ month: mb.ym }} />

      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi
          module="finance"
          icon="income"
          label={t("الإيرادات")}
          value={money(rev)}
          delta={{ text: `${pct(rev, pRev)}% ${t("عن الشهر السابق")}`, up: rev >= pRev }}
          href="/finance/income-statement"
        />
        <Kpi
          module="finance"
          icon="receipt"
          label={t("المصروفات")}
          value={money(exp)}
          delta={{ text: `${pct(exp, pExp)}% ${t("عن الشهر السابق")}`, up: exp >= pExp, good: exp <= pExp }}
          href="/finance/income-statement"
        />
        <Kpi
          module="finance"
          icon="money"
          label={t("صافي الربح")}
          value={money(profit)}
          negative={profit < 0}
          delta={rev ? { text: `${t("هامش")} ${Math.round((profit / rev) * 100)}%`, up: profit >= 0 } : undefined}
        />
        <Kpi module="finance" icon="wallet" label={t("النقدية والبنوك")} value={money(cash)} href="/finance/treasury" />
      </div>

      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi module="finance" icon="receivable" label={t("لنا عند العملاء والمنصات")} value={money(sumOf(ar, "ledger"))} href="/finance/customers" />
        <Kpi module="finance" icon="payable" label={t("علينا للموردين")} value={money(sumOf(ap, "ledger"))} href="/finance/suppliers" />
        <Kpi module="finance" icon="clock" label={`${t("فواتير عملاء متأخرة")} (${lateIn})`} value={money(sumOf(ar, "late_total"))} negative={lateIn > 0} href="/finance/reports/aging" />
        <Kpi module="finance" icon="clock" label={`${t("فواتير موردين متأخرة")} (${lateOut})`} value={money(sumOf(ap, "late_total"))} negative={lateOut > 0} href="/finance/reports/aging?dir=purchase" />
      </div>
      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Kpi module="finance" icon="clock" label={t("قيود بانتظار الاعتماد")} value={pend.length} href="/finance/journal?status=submitted" />
        <Kpi
          module="finance"
          icon="budget"
          label={t("استهلاك الموازنة")}
          value={totalBudget ? `${Math.round((exp / totalBudget) * 100)}%` : "—"}
          negative={totalBudget > 0 && exp > totalBudget}
          href={`/finance/budget?month=${mb.ym}${company ? `&company=${company}` : ""}`}
        />
      </div>

      {due.length > 0 && (
        <Card title={t("أقرب الفواتير استحقاقاً")} subtitle={t("الأقدم أولاً، للعملاء والموردين")}>
          <ul className="divide-y divide-slate-100 text-sm">
            {due.slice(0, 6).map((i) => {
              const on = i.due_date ?? i.invoice_date;
              return (
                <li key={i.id}>
                  <Link href={`/finance/invoices/${i.id}`} className="flex items-center justify-between gap-3 py-3 hover:bg-slate-50">
                    <span className="min-w-0">
                      <span className="block truncate font-medium text-slate-800">{partyName.get(i.party_id) ?? "—"}</span>
                      <span className="text-xs text-slate-500">{i.dir === "sales" ? t("نحصّلها") : t("ندفعها")} · <bdi>{date(on)}</bdi></span>
                    </span>
                    <span className="flex items-center gap-2">
                      {i.due_date && i.due_date < today && <Badge tone="red">{t("متأخرة")}</Badge>}
                      <span className="num font-semibold">{money(i.left_amount)}</span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </Card>
      )}

      <Card title={t("الإيرادات والمصروفات وصافي الربح")} subtitle={t("آخر 6 أشهر")}>
        <TrendChart
          data={trend}
          rtl={lang === "ar"}
          locale={locale}
          labels={{ revenue: t("الإيرادات"), expense: t("المصروفات"), profit: t("صافي الربح") }}
        />
      </Card>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <Card title={t("توزيع المصروفات")} subtitle={monthName}>
          {donut.length ? (
            <Donut data={donut} locale={locale} colors={CHART_COLORS} center={t("د.ك")} />
          ) : (
            <p className="py-10 text-center text-sm text-slate-500">{t("لا توجد مصروفات مرحّلة لهذا الشهر.")}</p>
          )}
        </Card>
        <Card title={t("مصادر الإيرادات")} subtitle={monthName}>
          {revDonut.length ? (
            <Donut data={revDonut} locale={locale} colors={["#059669", "#f59e0b", "#0284c7", "#7c3aed", "#e11d48", "#64748b"]} center={t("د.ك")} />
          ) : (
            <p className="py-10 text-center text-sm text-slate-500">{t("لا توجد إيرادات مرحّلة لهذا الشهر.")}</p>
          )}
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-5">
        <Card className="xl:col-span-3" title={t("الفعلي مقابل الموازنة")} subtitle={monthName}>
          {bars.length ? (
            <BudgetBars data={bars} locale={locale} labels={{ actual: t("الفعلي"), budget: t("الموازنة") }} />
          ) : (
            <p className="py-10 text-center text-sm text-slate-500">{t("لم تُحدَّد موازنة لهذا الشهر بعد.")}</p>
          )}
        </Card>
        <Card
          className="xl:col-span-2"
          title={t("بانتظار الاعتماد")}
          actions={<Link href="/finance/journal?status=submitted" className="text-sm font-medium text-brand hover:underline">{t("عرض الكل")}</Link>}
        >
          {pend.length ? (
            <ul className="divide-y divide-slate-100">
              {pend.map((e) => (
                <li key={e.id}>
                  <Link href={`/finance/journal/${e.id}`} className="flex items-center justify-between gap-3 py-3 transition hover:bg-slate-50">
                    <div className="min-w-0">
                      <div className="truncate text-sm font-medium text-slate-800">
                        <span className="num text-slate-400">#{e.entry_no}</span> {e.description}
                      </div>
                      <div className="text-xs text-slate-500">
                        {date(e.entry_date)} · {t("مستوى")} {e.approved_levels}/{e.required_levels}
                      </div>
                    </div>
                    <div className="text-end">
                      <div className="num text-sm font-semibold">{money(e.total)}</div>
                      <Badge tone={STATUS_BADGES[e.status].tone}>{t(STATUS_BADGES[e.status].label)}</Badge>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="py-10 text-center text-sm text-slate-500">{t("لا توجد قيود معلّقة.")}</p>
          )}
        </Card>
      </div>
    </div>
  );
}
