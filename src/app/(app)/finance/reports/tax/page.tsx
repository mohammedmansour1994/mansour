import { createClient } from "@/lib/supabase/server";
import { requirePerm } from "@/lib/auth";
import { getI18n } from "@/lib/i18n";
import { rpcAll, sp1, todayIso } from "@/lib/gl";
import { round3 } from "@/lib/invoices";
import { Kpi, PageHeader } from "@/components/ui";
import { FinanceFilters } from "@/components/FinanceFilters";
import { ReportTable } from "@/components/ReportTable";
import type { InvoiceReportRow } from "../sales/page";

/** Tax charged to customers less tax paid to suppliers, month by month. */
export default async function TaxReport({ searchParams }: PageProps<"/finance/reports/tax">) {
  const ctx = await requirePerm("finance", "view");
  const sp = await searchParams;
  const { t, locale, money, date } = await getI18n();
  const supabase = await createClient();
  const from = sp1(sp, "from") || `${new Date().getFullYear()}-01-01`;
  const to = sp1(sp, "to") || todayIso();
  const data = await rpcAll<InvoiceReportRow>(supabase, "invoice_report", { p_company: ctx.company?.id, p_from: from, p_to: to }, ["month", "direction", "party_id", "doc"]);
  const keys = ["sales", "out", "buys", "in", "net"] as const;
  const zero = () => ({ sales: 0, out: 0, buys: 0, in: 0, net: 0 });
  const m = new Map<string, ReturnType<typeof zero>>();
  const total = zero();
  for (const r of data) {
    const row = m.get(r.month) ?? zero();
    for (const c of [row, total]) {
      if (r.direction === "sales") { c.sales = round3(c.sales + Number(r.net)); c.out = round3(c.out + Number(r.tax)); }
      else { c.buys = round3(c.buys + Number(r.net)); c.in = round3(c.in + Number(r.tax)); }
      c.net = round3(c.out - c.in);
    }
    m.set(r.month, row);
  }
  return (
    <div>
      <PageHeader module="finance" icon="calc" title={t("تقرير الضرائب")} subtitle={`${date(from)} — ${date(to)}`} />
      <div className="print:hidden"><FinanceFilters t={t} companies={[]} company={null} mode="range" values={{ from, to }} /></div>
      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Kpi module="finance" icon="up" label={t("ضريبة المبيعات")} value={money(total.out)} />
        <Kpi module="finance" icon="dn" label={t("ضريبة المشتريات")} value={money(total.in)} />
        <Kpi module="finance" icon="calc" label={total.net < 0 ? t("صافي ضريبة لنا") : t("صافي ضريبة علينا")} value={money(Math.abs(total.net))} />
      </div>
      <ReportTable
        name="tax"
        columns={[
          { key: "name", label: t("الشهر") }, { key: "sales", label: t("المبيعات قبل الضريبة"), type: "money" }, { key: "out", label: t("ضريبة المبيعات"), type: "money" },
          { key: "buys", label: t("المشتريات قبل الضريبة"), type: "money" }, { key: "in", label: t("ضريبة المشتريات"), type: "money" }, { key: "net", label: t("الصافي"), type: "money" },
        ]}
        rows={[...m].sort(([a], [b]) => a.localeCompare(b)).map(([ym, c]) => ({
          id: ym,
          cells: { name: new Date(Number(ym.slice(0, 4)), Number(ym.slice(5)) - 1, 1).toLocaleDateString(locale, { month: "long", year: "numeric" }), ...Object.fromEntries(keys.map((k) => [k, c[k]])) },
        }))}
        totals={{ name: t("الإجمالي"), ...total }}
      />
      <p className="text-xs text-slate-500">{t("الضريبة اختيارية: تظهر هنا فقط لو كتبت نسبتها على الفاتورة.")}</p>
    </div>
  );
}
