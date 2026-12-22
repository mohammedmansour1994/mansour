import { createClient } from "@/lib/supabase/server";
import { requirePerm } from "@/lib/auth";
import { getI18n } from "@/lib/i18n";
import { accLabel, accountTotals, isoDate, loadGl, monthBounds, pickCompany, rolledBalance, sp1 } from "@/lib/gl";
import { Kpi, PageHeader } from "@/components/ui";
import { FinanceFilters } from "@/components/FinanceFilters";
import { Statement, treeRows, type StRow } from "@/components/Statement";

export default async function IncomeStatement({ searchParams }: PageProps<"/finance/income-statement">) {
  const ctx = await requirePerm("finance", "view");
  const sp = await searchParams;
  const { t, lang, money, date } = await getI18n();
  const supabase = await createClient();
  const company = pickCompany(sp, ctx.companies);
  const mb = monthBounds();
  const from = sp1(sp, "from") || mb.from;
  const to = sp1(sp, "to") || mb.to;
  // Comparison: the same number of days immediately before
  const days = Math.round((new Date(to).getTime() - new Date(from).getTime()) / 86400000) + 1;
  const pTo = new Date(from);
  pTo.setDate(pTo.getDate() - 1);
  const pFrom = new Date(pTo);
  pFrom.setDate(pFrom.getDate() - days + 1);

  const [gl, cur, prev] = await Promise.all([
    loadGl(supabase),
    accountTotals(supabase, company, from, to),
    accountTotals(supabase, company, isoDate(pFrom), isoDate(pTo)),
  ]);
  const val = (a: Parameters<typeof rolledBalance>[2]) => [rolledBalance(gl, cur, a), rolledBalance(gl, prev, a)];
  const label = (a: Parameters<typeof accLabel>[0]) => accLabel(a, lang);
  const revRoot = gl.byCode.get("4")!;
  const expRoot = gl.byCode.get("5")!;
  const rev = revRoot ? val(revRoot) : [0, 0];
  const exp = expRoot ? val(expRoot) : [0, 0];
  const net = [rev[0] - exp[0], rev[1] - exp[1]];

  const rows: StRow[] = [
    ...(revRoot ? treeRows(revRoot, gl.children, val, label).slice(1) : []),
    { key: "trev", label: t("إجمالي الإيرادات"), depth: 0, values: rev, kind: "total" },
    ...(expRoot ? treeRows(expRoot, gl.children, val, label, 0, true).slice(1) : []),
    { key: "texp", label: t("إجمالي المصروفات"), depth: 0, values: exp, kind: "total", invert: true },
    { key: "net", label: net[0] >= 0 ? t("صافي الربح") : t("صافي الخسارة"), depth: 0, values: net, kind: "grand" },
  ];

  return (
    <div>
      <PageHeader
        module="finance"
        icon="income"
        title={t("الأرباح والخسائر")}
        subtitle={`${date(from)} — ${date(to)} · ${t("مقارنة بالفترة السابقة")} ${date(isoDate(pFrom))} — ${date(isoDate(pTo))}`}
      />
      <FinanceFilters t={t} companies={ctx.companies} company={company} mode="range" values={{ from, to }} />
      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Kpi module="finance" icon="income" label={t("الإيرادات")} value={money(rev[0])} />
        <Kpi module="finance" icon="receipt" label={t("المصروفات")} value={money(exp[0])} />
        <Kpi
          module="finance"
          icon="money"
          label={t("هامش صافي الربح")}
          value={rev[0] ? `${Math.round((net[0] / rev[0]) * 100)}%` : "—"}
          negative={net[0] < 0}
        />
      </div>
      <Statement name="income-statement" columns={[t("الفترة الحالية"), t("الفترة السابقة")]} rows={rows} fmt={money} showChange={t("التغير")} />
    </div>
  );
}
