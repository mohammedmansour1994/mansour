import { createClient } from "@/lib/supabase/server";
import { requirePerm } from "@/lib/auth";
import { getI18n } from "@/lib/i18n";
import { accLabel, accountTotals, loadGl, pickCompany, rolledBalance, sp1, sumType, todayIso } from "@/lib/gl";
import { Badge, Kpi, PageHeader } from "@/components/ui";
import { FinanceFilters } from "@/components/FinanceFilters";
import { Statement, treeRows, type StRow } from "@/components/Statement";

export default async function BalanceSheet({ searchParams }: PageProps<"/finance/balance-sheet">) {
  const ctx = await requirePerm("finance", "view");
  const sp = await searchParams;
  const { t, lang, money, date } = await getI18n();
  const supabase = await createClient();
  const company = pickCompany(sp, ctx.companies);
  const asof = sp1(sp, "asof") || todayIso();
  const [gl, tot] = await Promise.all([loadGl(supabase), accountTotals(supabase, company, null, asof)]);
  const val = (a: Parameters<typeof rolledBalance>[2]) => [rolledBalance(gl, tot, a)];
  const label = (a: Parameters<typeof accLabel>[0]) => accLabel(a, lang);
  const root = (c: string) => gl.byCode.get(c);
  const sum = (c: string) => (root(c) ? rolledBalance(gl, tot, root(c)!) : 0);

  const assets = sum("1");
  const liab = sum("2");
  const earnings = sumType(gl, tot, "revenue") - sumType(gl, tot, "expense");
  const equity = sum("3") + earnings;
  const balanced = Math.abs(assets - liab - equity) < 0.001;

  const rows: StRow[] = [
    ...(root("1") ? treeRows(root("1")!, gl.children, val, label) : []),
    { key: "ta", label: t("إجمالي الأصول"), depth: 0, values: [assets], kind: "grand" },
    ...(root("2") ? treeRows(root("2")!, gl.children, val, label) : []),
    { key: "tl", label: t("إجمالي الخصوم"), depth: 0, values: [liab], kind: "total" },
    ...(root("3") ? treeRows(root("3")!, gl.children, val, label) : []),
    { key: "ce", label: t("أرباح (خسائر) الفترة غير المُقفلة"), depth: 1, values: [earnings], kind: "line" },
    { key: "te", label: t("إجمالي حقوق الملكية"), depth: 0, values: [equity], kind: "total" },
    { key: "tle", label: t("إجمالي الخصوم وحقوق الملكية"), depth: 0, values: [liab + equity], kind: "grand" },
  ];

  return (
    <div>
      <PageHeader module="finance" icon="balance" title={t("المركز المالي (الميزانية العمومية)")} subtitle={`${t("كما في")} ${date(asof)}`} />
      <FinanceFilters t={t} companies={ctx.companies} company={company} mode="asof" values={{ asof }} />
      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi module="finance" icon="balance" label={t("إجمالي الأصول")} value={money(assets)} />
        <Kpi module="finance" icon="receipt" label={t("إجمالي الخصوم")} value={money(liab)} />
        <Kpi module="finance" icon="wallet" label={t("حقوق الملكية")} value={money(equity)} negative={equity < 0} />
        <Kpi
          module="finance"
          icon={balanced ? "ok" : "bad"}
          label={t("الأصول = الخصوم + حقوق الملكية")}
          value={balanced ? <Badge tone="green">{t("متوازن")}</Badge> : <Badge tone="red">{t("غير متوازن")}</Badge>}
        />
      </div>
      <Statement name="balance-sheet" columns={[t("الرصيد")]} rows={rows} fmt={money} />
    </div>
  );
}
