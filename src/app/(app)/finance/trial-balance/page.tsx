import { createClient } from "@/lib/supabase/server";
import { requirePerm } from "@/lib/auth";
import { getI18n } from "@/lib/i18n";
import { TYPE_LABELS, accLabel, accountTotals, loadGl, monthBounds, pickCompany, sp1 } from "@/lib/gl";
import { dayBefore } from "@/lib/account-lines";
import { PrintButton } from "@/components/PrintButton";
import { Badge, Kpi, PageHeader } from "@/components/ui";
import { FinanceFilters } from "@/components/FinanceFilters";
import { DataTable } from "@/components/DataTable";

export default async function TrialBalance({ searchParams }: PageProps<"/finance/trial-balance">) {
  const ctx = await requirePerm("finance", "view");
  const sp = await searchParams;
  const { t, lang, money } = await getI18n();
  const supabase = await createClient();
  const company = pickCompany(sp, ctx.companies);
  const mb = monthBounds();
  const from = sp1(sp, "from") || `${mb.year}-01-01`;
  const to = sp1(sp, "to") || mb.to;

  const [gl, period, opening] = await Promise.all([
    loadGl(supabase),
    accountTotals(supabase, company, from, to),
    accountTotals(supabase, company, null, dayBefore(from)),
  ]);

  const rows = gl.all
    .filter((a) => a.is_postable && (period.has(a.id) || opening.has(a.id)))
    .map((a) => {
      const p = period.get(a.id) ?? { debit: 0, credit: 0 };
      const o = opening.get(a.id) ?? { debit: 0, credit: 0 };
      const openNet = o.debit - o.credit;
      const net = Math.round((openNet + p.debit - p.credit) * 1000) / 1000;
      return {
        id: a.id,
        code: a.code,
        name: accLabel(a, lang),
        type: a.type,
        open_dr: openNet > 0 ? openNet : null,
        open_cr: openNet < 0 ? -openNet : null,
        debit: p.debit || null,
        credit: p.credit || null,
        close_dr: net > 0 ? net : null,
        close_cr: net < 0 ? -net : null,
      };
    });
  const sum = (k: "debit" | "credit" | "close_dr" | "close_cr") => rows.reduce((s, r) => s + (r[k] ?? 0), 0);
  const td = sum("debit"), tc = sum("credit");
  const balanced = Math.abs(sum("close_dr") - sum("close_cr")) < 0.001;
  const typeBadges = Object.fromEntries(
    Object.entries(TYPE_LABELS).map(([k, v]) => [k, { label: t(v), tone: ({ asset: "blue", liability: "amber", equity: "violet", revenue: "green", expense: "red" } as const)[k as keyof typeof TYPE_LABELS] }]),
  );

  return (
    <div>
      <PageHeader module="finance" icon="trial" title={t("ميزان المراجعة")} subtitle={t("أرصدة افتتاحية وحركة الفترة وأرصدة ختامية لكل حساب")} actions={<PrintButton label={t("طباعة / PDF")} />} />
      <FinanceFilters t={t} companies={ctx.companies} company={company} mode="range" values={{ from, to }} />
      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Kpi module="finance" icon="up" label={t("إجمالي المدين (الفترة)")} value={money(td)} />
        <Kpi module="finance" icon="dn" label={t("إجمالي الدائن (الفترة)")} value={money(tc)} />
        <Kpi
          module="finance"
          icon={balanced ? "ok" : "bad"}
          label={t("توازن الميزان")}
          value={balanced ? <Badge tone="green">{t("متوازن")}</Badge> : <Badge tone="red">{t("غير متوازن")}</Badge>}
        />
      </div>
      <DataTable
        lang={lang}
        currency={t("د.ك")}
        exportName="trial-balance"
        pageSize={200}
        rows={rows}
        columns={[
          { key: "code", label: t("الرمز"), type: "ltr" },
          { key: "name", label: t("الحساب"), bold: true, href: `/finance/reports/ledger?account={id}&from=${from}&to=${to}` },
          { key: "type", label: t("النوع"), type: "badge", badges: typeBadges },
          { key: "open_dr", label: t("افتتاحي مدين"), type: "money" },
          { key: "open_cr", label: t("افتتاحي دائن"), type: "money" },
          { key: "debit", label: t("حركة مدين"), type: "money" },
          { key: "credit", label: t("حركة دائن"), type: "money" },
          { key: "close_dr", label: t("ختامي مدين"), type: "money" },
          { key: "close_cr", label: t("ختامي دائن"), type: "money" },
        ]}
        filters={[{ key: "type", label: t("النوع"), options: Object.entries(TYPE_LABELS).map(([k, v]) => ({ value: k, label: t(v) })) }]}
      />
    </div>
  );
}
