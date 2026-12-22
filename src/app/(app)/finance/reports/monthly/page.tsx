import { createClient } from "@/lib/supabase/server";
import { requirePerm } from "@/lib/auth";
import { getI18n } from "@/lib/i18n";
import { accLabel, loadGl, monthBounds, monthlyTotals, naturalBalance, sp1 } from "@/lib/gl";
import { round3 } from "@/lib/invoices";
import { PageHeader } from "@/components/ui";
import { FinanceFilters } from "@/components/FinanceFilters";
import { ReportTable, type RRow } from "@/components/ReportTable";

/** Revenue and expenses of a year, item by item and month by month. */
export default async function MonthlyReport({ searchParams }: PageProps<"/finance/reports/monthly">) {
  const ctx = await requirePerm("finance", "view");
  const sp = await searchParams;
  const { t, lang, locale } = await getI18n();
  const supabase = await createClient();
  const year = Number(sp1(sp, "year")) || new Date().getFullYear();
  const months = Array.from({ length: 12 }, (_, i) => monthBounds(`${year}-${String(i + 1).padStart(2, "0")}`));
  const [gl, totals] = await Promise.all([loadGl(supabase), monthlyTotals(supabase, ctx.company?.id ?? null, months)]);
  const line = (id: string, name: string, v: number[], strong = false, href?: string): RRow => ({
    id, strong, href, cells: { name, ...Object.fromEntries(v.map((x, i) => [`m${i}`, round3(x)])), total: round3(v.reduce((a, b) => a + b, 0)) },
  });
  const section = (type: "revenue" | "expense", title: string) => {
    const sum = months.map(() => 0);
    const rows = gl.all.filter((a) => a.type === type && a.is_postable).flatMap((a) => {
      const v = totals.map((m) => { const x = m.get(a.id); return x ? naturalBalance(type, x.debit, x.credit) : 0; });
      if (!v.some(Boolean)) return [];
      v.forEach((x, i) => (sum[i] += x));
      return [line(a.id, accLabel(a, lang), v, false, `/finance/reports/ledger?account=${a.id}&from=${year}-01-01&to=${year}-12-31`)];
    });
    return { rows: [...rows, line(type, title, sum, true)], sum };
  };
  const rev = section("revenue", t("إجمالي الإيرادات"));
  const exp = section("expense", t("إجمالي المصروفات"));
  const net = line("net", t("صافي الربح"), rev.sum.map((x, i) => x - exp.sum[i]));

  return (
    <div>
      <PageHeader module="finance" icon="trend" title={t("الإيرادات والمصروفات شهر بشهر")} subtitle={String(year)} />
      <div className="print:hidden"><FinanceFilters t={t} companies={[]} company={null} mode="year" values={{ year }} /></div>
      <ReportTable
        name={`monthly-${year}`}
        columns={[
          { key: "name", label: t("البند") },
          ...months.map((m, i) => ({ key: `m${i}`, label: new Date(m.year, m.month - 1, 1).toLocaleDateString(locale, { month: "short" }), type: "money" as const })),
          { key: "total", label: t("الإجمالي"), type: "money" },
        ]}
        rows={[...rev.rows, ...exp.rows]}
        totals={net.cells}
      />
    </div>
  );
}
