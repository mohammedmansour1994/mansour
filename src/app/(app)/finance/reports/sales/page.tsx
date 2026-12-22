import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { requirePerm } from "@/lib/auth";
import { getI18n } from "@/lib/i18n";
import { rpcAll, sp1, todayIso } from "@/lib/gl";
import { round3 } from "@/lib/invoices";
import { Card, Kpi, PageHeader } from "@/components/ui";
import { FinanceFilters } from "@/components/FinanceFilters";
import { ReportTable, type RCol } from "@/components/ReportTable";

export type InvoiceReportRow = { month: string; direction: string; party_id: string; doc: string; n: number; net: number; tax: number; total: number; discount: number };

/** Sales and purchases by month and by customer or supplier, after credit and debit notes. */
export default async function SalesReport({ searchParams }: PageProps<"/finance/reports/sales">) {
  const ctx = await requirePerm("finance", "view");
  const sp = await searchParams;
  const { t, lang, locale, money, date } = await getI18n();
  const supabase = await createClient();
  const dir = sp1(sp, "dir") === "purchase" ? "purchase" : "sales";
  const from = sp1(sp, "from") || `${new Date().getFullYear()}-01-01`;
  const to = sp1(sp, "to") || todayIso();
  const [data, { data: parties }] = await Promise.all([
    rpcAll<InvoiceReportRow>(supabase, "invoice_report", { p_company: ctx.company?.id, p_from: from, p_to: to }, ["month", "direction", "party_id", "doc"]),
    supabase.from("parties").select("id, name, name_en"),
  ]);
  const names = new Map((parties ?? []).map((p) => [p.id, lang === "en" ? p.name_en || p.name : p.name]));
  const mine = data.filter((r) => r.direction === dir);
  const group = (key: (r: InvoiceReportRow) => string) => {
    const m = new Map<string, { n: number; inv: number; notes: number; tax: number; total: number }>();
    for (const r of mine) {
      const c = m.get(key(r)) ?? { n: 0, inv: 0, notes: 0, tax: 0, total: 0 };
      if (r.doc === "invoice") { c.n += Number(r.n); c.inv += Number(r.net); } else c.notes += Number(r.net);
      c.tax += Number(r.tax);
      c.total += Number(r.total);
      m.set(key(r), c);
    }
    return [...m].map(([id, c]) => ({ id, n: c.n, inv: round3(c.inv), notes: round3(c.notes), tax: round3(c.tax), total: round3(c.total) }));
  };
  const months = group((r) => r.month).sort((a, b) => a.id.localeCompare(b.id));
  const byParty = group((r) => r.party_id).sort((a, b) => b.total - a.total);
  const sum = (d: string) => round3(data.filter((r) => r.direction === d).reduce((s, r) => s + Number(r.total), 0));
  const all = { n: 0, inv: 0, notes: 0, tax: 0, total: 0 };
  for (const m of months) for (const k of Object.keys(all) as (keyof typeof all)[]) all[k] = round3(all[k] + m[k]);
  const cols = (first: string): RCol[] => [
    { key: "name", label: first }, { key: "n", label: t("عدد الفواتير"), type: "count" }, { key: "inv", label: t("الفواتير قبل الضريبة"), type: "money" },
    { key: "notes", label: t("إشعارات"), type: "money" }, { key: "tax", label: t("الضريبة"), type: "money" }, { key: "total", label: t("الإجمالي"), type: "money" },
  ];
  const monthName = (ym: string) => new Date(Number(ym.slice(0, 4)), Number(ym.slice(5)) - 1, 1).toLocaleDateString(locale, { month: "long", year: "numeric" });

  return (
    <div>
      <PageHeader module="finance" icon="reports" title={t("تقرير المبيعات والمشتريات")} subtitle={`${dir === "sales" ? t("المبيعات") : t("المشتريات")} · ${date(from)} — ${date(to)}`} />
      <div className="mb-5 flex gap-1 rounded-2xl bg-slate-100 p-1 print:hidden">
        {([["sales", t("المبيعات")], ["purchase", t("المشتريات")]] as const).map(([k, l]) => (
          <Link key={k} href={`/finance/reports/sales?dir=${k}&from=${from}&to=${to}`} className={`flex-1 rounded-xl px-4 py-2.5 text-center text-sm font-semibold ${dir === k ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-800"}`}>{l}</Link>
        ))}
      </div>
      <div className="print:hidden"><FinanceFilters t={t} companies={[]} company={null} mode="range" values={{ from, to }} extra={<input type="hidden" name="dir" value={dir} />} /></div>
      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Kpi module="finance" icon="up" label={t("إجمالي المبيعات")} value={money(sum("sales"))} />
        <Kpi module="finance" icon="dn" label={t("إجمالي المشتريات")} value={money(sum("purchase"))} />
        <Kpi module="finance" icon="receipt" label={t("عدد الفواتير")} value={all.n} />
      </div>
      <Card title={t("حسب الشهر")}>
        <ReportTable name={`${dir}-by-month`} columns={cols(t("الشهر"))} rows={months.map(({ id, ...c }) => ({ id, href: `/finance/invoices?year=${id.slice(0, 4)}&month=${Number(id.slice(5))}&dir=${dir}`, cells: { name: monthName(id), ...c } }))} totals={{ name: t("الإجمالي"), ...all }} />
      </Card>
      <Card title={dir === "sales" ? t("حسب العميل") : t("حسب المورد")}>
        <ReportTable name={`${dir}-by-party`} columns={cols(t("الاسم"))} rows={byParty.map(({ id, ...c }) => ({ id, href: `/finance/parties/${id}`, cells: { name: names.get(id) ?? "—", ...c } }))} totals={{ name: t("الإجمالي"), ...all }} />
      </Card>
      <p className="text-xs text-slate-500">{t("الفواتير المرحّلة في الحسابات فقط، حسب تاريخ الفاتورة.")}</p>
    </div>
  );
}
