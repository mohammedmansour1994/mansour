import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getCtx } from "@/lib/auth";
import { getI18n } from "@/lib/i18n";
import { CHART_COLORS } from "@/lib/theme";
import { accLabel, accountTotals, byGroup, lastMonths, loadGl, monthBounds, naturalBalance, pickCompany, sp1, sumType } from "@/lib/gl";
import { Card, Kpi, PageHeader } from "@/components/ui";
import { FinanceFilters } from "@/components/FinanceFilters";
import { Donut, TrendChart } from "@/components/Charts";
import { PrintButton } from "@/components/PrintButton";
import { BrandMark } from "@/components/BrandMark";

/** One printable page for the board: results, cash, receivables, payables and the spend cycle. */
export default async function BoardReport({ searchParams }: PageProps<"/finance/reports/board">) {
  const ctx = await getCtx();
  if (!ctx.has("reports.board") && !ctx.has("reports.view")) redirect("/");
  const sp = await searchParams;
  const { t, lang, locale, money, date } = await getI18n();
  const supabase = await createClient();
  const company = pickCompany(sp, ctx.companies);
  const mb = monthBounds(sp1(sp, "month"));
  const months = lastMonths(12, mb.ym);
  const ytdFrom = `${mb.year}-01-01`;

  const [gl, trendTotals, ytd, asOf, emp, party, reqs, vouchers] = await Promise.all([
    loadGl(supabase),
    Promise.all(months.map((m) => accountTotals(supabase, company, m.from, m.to))),
    accountTotals(supabase, company, ytdFrom, mb.to),
    accountTotals(supabase, company, null, mb.to),
    supabase.rpc("subledger_totals", { p_kind: "employee", p_company: company, p_from: ytdFrom, p_to: mb.to }),
    supabase.rpc("subledger_totals", { p_kind: "party", p_company: company, p_from: ytdFrom, p_to: mb.to }),
    (() => {
      let q = supabase.from("payment_requests").select("status, amount").gte("request_date", mb.from).lte("request_date", mb.to);
      if (company) q = q.eq("company_id", company);
      return q;
    })(),
    (() => {
      let q = supabase.from("vouchers").select("type, amount, status").gte("voucher_date", mb.from).lte("voucher_date", mb.to).eq("status", "issued");
      if (company) q = q.eq("company_id", company);
      return q;
    })(),
  ]);

  const cur = trendTotals[trendTotals.length - 1];
  const rev = sumType(gl, cur, "revenue");
  const exp = sumType(gl, cur, "expense");
  const yRev = sumType(gl, ytd, "revenue");
  const yExp = sumType(gl, ytd, "expense");
  const bal = (codes: (a: (typeof gl.all)[number]) => boolean) =>
    gl.all.filter(codes).reduce((s, a) => {
      const x = asOf.get(a.id);
      return s + (x ? naturalBalance(a.type, x.debit, x.credit) : 0);
    }, 0);
  const cash = bal((a) => !!a.is_cash);
  const holders = (d: unknown) => (d ?? []) as { opening: number; debit: number; credit: number }[];
  const net = (r: { opening: number; debit: number; credit: number }) => Number(r.opening) + Number(r.debit) - Number(r.credit);
  const empRecv = holders(emp.data).map(net).filter((x) => x > 0).reduce((a, b) => a + b, 0);
  const empPay = -holders(emp.data).map(net).filter((x) => x < 0).reduce((a, b) => a + b, 0);
  const partyRecv = holders(party.data).map(net).filter((x) => x > 0).reduce((a, b) => a + b, 0);
  const partyPay = -holders(party.data).map(net).filter((x) => x < 0).reduce((a, b) => a + b, 0);

  const R = (reqs.data ?? []) as { status: string; amount: number }[];
  const sumBy = (f: (s: string) => boolean) => R.filter((r) => f(r.status)).reduce((s, r) => s + Number(r.amount), 0);
  const countBy = (f: (s: string) => boolean) => R.filter((r) => f(r.status)).length;
  const V = (vouchers.data ?? []) as { type: string; amount: number }[];
  const vSum = (k: string) => V.filter((v) => v.type === k).reduce((s, v) => s + Number(v.amount), 0);

  const trend = months.map((m, i) => {
    const r = sumType(gl, trendTotals[i], "revenue");
    const e = sumType(gl, trendTotals[i], "expense");
    return { label: new Date(m.year, m.month - 1, 1).toLocaleDateString(locale, { month: "short" }), revenue: Math.round(r), expense: Math.round(e), profit: Math.round(r - e) };
  });
  const donut = byGroup(gl, ytd, "expense").slice(0, 8).map((g) => ({ name: accLabel(g.acc, lang), value: Math.round(g.value) }));
  const margin = (r: number, e: number) => (r ? `${Math.round(((r - e) / r) * 100)}%` : "—");
  const monthName = new Date(mb.year, mb.month - 1, 1).toLocaleDateString(locale, { month: "long", year: "numeric" });
  const cname = company ? ctx.companies.find((c) => c.id === company) : null;

  return (
    <div>
      <div className="print:hidden">
        <PageHeader module="finance" icon="board" title={t("التقرير التنفيذي لمجلس الإدارة")} subtitle={monthName} actions={<PrintButton label={t("طباعة / حفظ PDF")} />} />
        <FinanceFilters t={t} companies={ctx.companies} company={company} mode="month" values={{ month: mb.ym }} />
      </div>

      <div className="card mb-6 flex items-center gap-4 p-5">
        <span className="print:hidden"><BrandMark companyId={company} /></span>
        <div className="flex-1">
          <div className="text-lg font-bold text-slate-800">{cname ? (lang === "en" ? cname.name_en || cname.name : cname.name) : t("شركة منصور")}</div>
          <div className="text-sm text-slate-500">
            {t("التقرير التنفيذي")} · {monthName} · {cname ? (lang === "en" ? cname.name_en || cname.name : cname.name) : t("كل الشركات (مجمّع)")}
          </div>
        </div>
        <div className="text-end text-xs text-slate-400">{t("أُعدّ في")} {date(new Date().toISOString())}</div>
      </div>

      <h2 className="mb-3 text-sm font-semibold text-slate-500">{t("نتائج الشهر")}</h2>
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Kpi module="finance" icon="income" label={t("الإيرادات")} value={money(rev)} />
        <Kpi module="finance" icon="receipt" label={t("المصروفات")} value={money(exp)} />
        <Kpi module="finance" icon="money" label={t("صافي الربح")} value={money(rev - exp)} negative={rev - exp < 0} />
        <Kpi module="finance" icon="trial" label={t("هامش صافي الربح")} value={margin(rev, exp)} negative={rev - exp < 0} />
      </div>
      <h2 className="mb-3 text-sm font-semibold text-slate-500">{t("منذ بداية السنة")}</h2>
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Kpi module="finance" icon="income" label={t("الإيرادات")} value={money(yRev)} />
        <Kpi module="finance" icon="receipt" label={t("المصروفات")} value={money(yExp)} />
        <Kpi module="finance" icon="money" label={t("صافي الربح")} value={money(yRev - yExp)} negative={yRev - yExp < 0} />
        <Kpi module="finance" icon="wallet" label={t("النقدية والبنوك")} value={money(cash)} />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card title={t("الإيرادات والمصروفات — آخر 12 شهراً")} className="lg:col-span-2">
          <TrendChart data={trend} labels={{ revenue: t("الإيرادات"), expense: t("المصروفات"), profit: t("صافي الربح") }} rtl={lang === "ar"} locale={locale} />
        </Card>
        <Card title={t("هيكل المصروفات منذ بداية السنة")}>
          <Donut data={donut} locale={locale} colors={CHART_COLORS} />
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title={t("الذمم")}>
          <dl className="divide-y divide-slate-100 text-sm">
            {[
              [t("مستحق على السائقين والموظفين (سلف، عهد، غرامات)"), empRecv],
              [t("مستحق للسائقين والموظفين"), empPay],
              [t("مستحق من المنصات والعملاء"), partyRecv],
              [t("مستحق للموردين والجهات"), partyPay],
            ].map(([l, v]) => (
              <div key={String(l)} className="flex justify-between py-2.5"><dt className="text-slate-600">{l}</dt><dd className="num font-semibold">{money(Number(v))}</dd></div>
            ))}
          </dl>
        </Card>
        <Card title={t("دورة الصرف هذا الشهر")}>
          <dl className="divide-y divide-slate-100 text-sm">
            {[
              [t("طلبات بانتظار المراجعة أو الاعتماد"), countBy((s) => s === "submitted" || s === "reviewed"), sumBy((s) => s === "submitted" || s === "reviewed")],
              [t("طلبات معتمدة بانتظار الصرف"), countBy((s) => s === "approved"), sumBy((s) => s === "approved")],
              [t("طلبات مصروفة"), countBy((s) => s === "paid"), sumBy((s) => s === "paid")],
              [t("طلبات مرفوضة"), countBy((s) => s === "rejected"), sumBy((s) => s === "rejected")],
            ].map(([l, c, v]) => (
              <div key={String(l)} className="flex justify-between py-2.5"><dt className="text-slate-600">{l} <span className="text-slate-400">({String(c)})</span></dt><dd className="num font-semibold">{money(Number(v))}</dd></div>
            ))}
            <div className="flex justify-between py-2.5"><dt className="text-slate-600">{t("سندات صرف صادرة")}</dt><dd className="num font-semibold">{money(vSum("payment"))}</dd></div>
            <div className="flex justify-between py-2.5"><dt className="text-slate-600">{t("سندات قبض صادرة")}</dt><dd className="num font-semibold">{money(vSum("receipt"))}</dd></div>
          </dl>
        </Card>
      </div>
      <div className="mt-10 hidden grid-cols-3 gap-8 text-center text-sm text-slate-600 print:grid">
        {[t("المدير المالي"), t("المدير العام"), t("رئيس مجلس الإدارة")].map((s) => (
          <div key={s}><div className="mb-10">{s}</div><div className="border-t border-slate-300 pt-1 text-xs text-slate-400">{t("التوقيع")}</div></div>
        ))}
      </div>
    </div>
  );
}
