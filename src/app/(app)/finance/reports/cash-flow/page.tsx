import { createClient } from "@/lib/supabase/server";
import { requireCap } from "@/lib/auth";
import { getI18n } from "@/lib/i18n";
import { accLabel, accountTotals, isoDate, loadGl, monthBounds, naturalBalance, pickCompany, sp1 } from "@/lib/gl";
import { Kpi, PageHeader } from "@/components/ui";
import { FinanceFilters } from "@/components/FinanceFilters";
import { Statement, type StRow } from "@/components/Statement";
import { PrintButton } from "@/components/PrintButton";

const CATS: [string, string][] = [
  ["operating", "التدفقات النقدية من الأنشطة التشغيلية"],
  ["investing", "التدفقات النقدية من الأنشطة الاستثمارية"],
  ["financing", "التدفقات النقدية من الأنشطة التمويلية"],
];

/** Direct-method cash flow: every posted entry that touches cash, classified by its other side. */
export default async function CashFlowPage({ searchParams }: PageProps<"/finance/reports/cash-flow">) {
  const ctx = await requireCap("reports.view");
  const sp = await searchParams;
  const { t, lang, money, date } = await getI18n();
  const supabase = await createClient();
  const company = pickCompany(sp, ctx.companies);
  const y = new Date().getFullYear();
  const from = sp1(sp, "from") || `${y}-01-01`;
  const to = sp1(sp, "to") || monthBounds().to;
  const dayBefore = new Date(from);
  dayBefore.setDate(dayBefore.getDate() - 1);

  const [gl, flow, opening, closing] = await Promise.all([
    loadGl(supabase),
    supabase.rpc("cash_flow", { p_company: company, p_from: from, p_to: to }),
    accountTotals(supabase, company, null, isoDate(dayBefore)),
    accountTotals(supabase, company, null, to),
  ]);
  if (flow.error) throw new Error(flow.error.message);
  const lines = (flow.data ?? []) as { category: string | null; account_id: string; amount: number }[];
  const cashBal = (tot: Awaited<ReturnType<typeof accountTotals>>) =>
    gl.all.filter((a) => a.is_cash).reduce((s, a) => {
      const x = tot.get(a.id);
      return s + (x ? naturalBalance("asset", x.debit, x.credit) : 0);
    }, 0);
  const open = cashBal(opening);
  const close = cashBal(closing);

  const rows: StRow[] = [{ key: "open", label: t("رصيد النقدية أول الفترة"), depth: 0, values: [open], kind: "total" }];
  const sums: Record<string, number> = {};
  for (const [cat, title] of CATS) {
    const items = lines
      .filter((l) => (l.category ?? "operating") === cat && Math.abs(Number(l.amount)) >= 0.0005)
      .map((l) => ({ acc: gl.byId.get(l.account_id), amount: Number(l.amount) }))
      .sort((a, b) => (a.acc?.code ?? "").localeCompare(b.acc?.code ?? ""));
    const sum = items.reduce((s, i) => s + i.amount, 0);
    sums[cat] = sum;
    rows.push({ key: cat, label: t(title), depth: 0, values: [sum], kind: "head" });
    for (const i of items) rows.push({ key: `${cat}-${i.acc?.id}`, label: accLabel(i.acc, lang), code: i.acc?.code, depth: 1, values: [i.amount], kind: "line" });
    rows.push({ key: `${cat}-t`, label: `${t("صافي")} ${t(title)}`, depth: 0, values: [sum], kind: "total" });
  }
  const net = Object.values(sums).reduce((a, b) => a + b, 0);
  rows.push({ key: "net", label: t("صافي التغير في النقدية"), depth: 0, values: [net], kind: "total" });
  rows.push({ key: "close", label: t("رصيد النقدية آخر الفترة"), depth: 0, values: [open + net], kind: "grand" });
  const diff = Math.abs(open + net - close);

  return (
    <div>
      <PageHeader
        module="finance"
        icon="cashflow"
        title={t("قائمة التدفقات النقدية")}
        subtitle={`${date(from)} — ${date(to)} · ${t("الطريقة المباشرة من القيود المرحّلة")}`}
        actions={<PrintButton label={t("طباعة")} />}
      />
      <FinanceFilters t={t} companies={ctx.companies} company={company} mode="range" values={{ from, to }} />
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Kpi module="finance" icon="wallet" label={t("نقدية أول الفترة")} value={money(open)} />
        <Kpi module="finance" icon="up" label={t("صافي التشغيل")} value={money(sums.operating ?? 0)} negative={(sums.operating ?? 0) < 0} />
        <Kpi module="finance" icon="cashflow" label={t("صافي التغير")} value={money(net)} negative={net < 0} />
        <Kpi module="finance" icon="balance" label={t("نقدية آخر الفترة")} value={money(close)} />
      </div>
      <Statement columns={[t("المبلغ")]} rows={rows} fmt={money} />
      <p className={`mt-3 text-sm ${diff < 0.01 ? "text-emerald-700" : "text-coral"}`}>
        {diff < 0.01
          ? t("✓ القائمة مطابقة لرصيد حسابات النقدية والبنوك في الأستاذ العام.")
          : `${t("تنبيه: فرق مع رصيد النقدية في الأستاذ العام بقيمة")} ${money(diff)}`}
      </p>
    </div>
  );
}
