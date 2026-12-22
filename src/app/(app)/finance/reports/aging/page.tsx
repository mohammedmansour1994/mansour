import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { requirePerm } from "@/lib/auth";
import { getI18n } from "@/lib/i18n";
import { sp1, todayIso } from "@/lib/gl";
import { partyAging, round3, sumOf } from "@/lib/invoices";
import { Kpi, PageHeader } from "@/components/ui";
import { FinanceFilters } from "@/components/FinanceFilters";
import { ReportTable } from "@/components/ReportTable";

/** Aging: how late each customer's or supplier's open invoices are, on any date. */
export default async function AgingReport({ searchParams }: PageProps<"/finance/reports/aging">) {
  const ctx = await requirePerm("finance", "view");
  const sp = await searchParams;
  const { t, lang, money, date } = await getI18n();
  const supabase = await createClient();
  const dir = sp1(sp, "dir") === "purchase" ? "purchase" : "sales";
  const asof = sp1(sp, "asof") || todayIso();
  const [aging, { data: parties }] = await Promise.all([
    partyAging(supabase, ctx.company?.id, dir, asof),
    supabase.from("parties").select("id, name, name_en"),
  ]);
  const names = new Map((parties ?? []).map((p) => [p.id, lang === "en" ? p.name_en || p.name : p.name]));
  const rows = aging.map((a) => ({ ...a, other: round3(Number(a.ledger) - Number(a.open_total)) })).sort((a, b) => Number(b.ledger) - Number(a.ledger));
  const cols = ["not_due", "d30", "d60", "d90", "older", "other", "ledger"] as const;
  const cells = (get: (k: (typeof cols)[number]) => number) => Object.fromEntries(cols.map((k) => [k, get(k)]));

  return (
    <div>
      <PageHeader module="finance" icon="clock" title={t("تقرير أعمار الديون")} subtitle={`${dir === "sales" ? t("المستحق لنا عند العملاء") : t("المستحق علينا للموردين")} · ${t("كما في")} ${date(asof)}`} />
      <div className="mb-5 flex gap-1 rounded-2xl bg-slate-100 p-1 print:hidden">
        {([["sales", t("العملاء")], ["purchase", t("الموردون")]] as const).map(([k, l]) => (
          <Link key={k} href={`/finance/reports/aging?dir=${k}&asof=${asof}`} className={`flex-1 rounded-xl px-4 py-2.5 text-center text-sm font-semibold ${dir === k ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-800"}`}>{l}</Link>
        ))}
      </div>
      <div className="print:hidden"><FinanceFilters t={t} companies={[]} company={null} mode="asof" values={{ asof }} extra={<input type="hidden" name="dir" value={dir} />} /></div>
      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Kpi module="finance" icon="wallet" label={t("إجمالي الرصيد")} value={money(sumOf(aging, "ledger"))} />
        <Kpi module="finance" icon="clock" label={t("متأخر عن موعده")} value={money(sumOf(aging, "late_total"))} negative={sumOf(aging, "late_total") > 0} />
        <Kpi module="finance" icon="receipt" label={t("فواتير متأخرة")} value={sumOf(aging, "late_count")} />
      </div>
      <ReportTable
        name={`aging-${dir}`}
        columns={[
          { key: "name", label: t("الاسم") }, { key: "not_due", label: t("لم يحن موعدها"), type: "money" }, { key: "d30", label: t("1 إلى 30 يوم"), type: "money" },
          { key: "d60", label: t("31 إلى 60 يوم"), type: "money" }, { key: "d90", label: t("61 إلى 90 يوم"), type: "money" }, { key: "older", label: t("أكثر من 90 يوم"), type: "money" },
          { key: "other", label: t("حركات بدون فاتورة"), type: "money" }, { key: "ledger", label: t("الرصيد"), type: "money" },
        ]}
        rows={rows.map((r) => ({ id: r.party_id, href: `/finance/parties/${r.party_id}`, cells: { name: names.get(r.party_id) ?? "—", ...cells((k) => Number(r[k])) } }))}
        totals={{ name: t("الإجمالي"), ...cells((k) => sumOf(rows, k)) }}
        empty={t("لا توجد أرصدة مفتوحة.")}
      />
      <p className="text-xs text-slate-500">{t("العمر محسوب من تاريخ الاستحقاق، ولو مش مكتوب فمن تاريخ الفاتورة.")}</p>
    </div>
  );
}
