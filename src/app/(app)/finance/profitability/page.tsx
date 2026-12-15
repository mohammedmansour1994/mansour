import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { requirePerm } from "@/lib/auth";
import { getI18n } from "@/lib/i18n";
import { monthBounds, pickCompany, sp1 } from "@/lib/gl";
import { Kpi, PageHeader } from "@/components/ui";
import { FinanceFilters } from "@/components/FinanceFilters";
import { DataTable } from "@/components/DataTable";

const DIMS = [
  { key: "employee", label: "السائقون", icon: "employees" },
  { key: "vehicle", label: "السيارات", icon: "vehicles" },
  { key: "group", label: "المجموعات", icon: "groups" },
  { key: "platform", label: "المنصات", icon: "finance" },
] as const;
const PLATFORMS: Record<string, string> = { talabat: "طلبات", keeta: "كيتا", other: "أخرى" };

export default async function Profitability({ searchParams }: PageProps<"/finance/profitability">) {
  const ctx = await requirePerm("finance", "view");
  const sp = await searchParams;
  const { t, lang, money } = await getI18n();
  const supabase = await createClient();
  const company = pickCompany(sp, ctx.companies);
  const mb = monthBounds();
  const from = sp1(sp, "from") || mb.from;
  const to = sp1(sp, "to") || mb.to;
  const dim = DIMS.find((d) => d.key === sp1(sp, "dim"))?.key ?? "employee";

  const { data, error } = await supabase.rpc("gl_dimension_pnl", { p_company: company, p_from: from, p_to: to, p_dim: dim });
  const list = ((data ?? []) as { dim_id: string | null; revenue: number; expense: number }[]).filter((r) => r.dim_id);
  const ids = list.map((r) => r.dim_id!);

  const names = new Map<string, string>();
  if (ids.length && dim === "employee") {
    const { data: e } = await supabase.from("employees").select("id, full_name_ar, full_name_en, employee_no").in("id", ids);
    for (const x of e ?? []) names.set(x.id, `${x.employee_no ? x.employee_no + " · " : ""}${lang === "en" ? x.full_name_en || x.full_name_ar : x.full_name_ar}`);
  } else if (ids.length && dim === "vehicle") {
    const { data: v } = await supabase.from("vehicles").select("id, plate_no").in("id", ids);
    for (const x of v ?? []) names.set(x.id, x.plate_no);
  } else if (ids.length && dim === "group") {
    const { data: g } = await supabase.from("driver_groups").select("id, name").in("id", ids);
    for (const x of g ?? []) names.set(x.id, x.name);
  } else for (const id of ids) names.set(id, t(PLATFORMS[id] ?? id));

  const rows = list
    .map((r) => {
      const rev = Number(r.revenue), exp = Number(r.expense), p = rev - exp;
      return {
        id: r.dim_id!,
        name: names.get(r.dim_id!) ?? "—",
        revenue: rev,
        expense: exp,
        profit: p,
        margin: rev ? `${Math.round((p / rev) * 100)}%` : "—",
        result: p >= 0 ? "profit" : "loss",
      };
    })
    .sort((a, b) => b.profit - a.profit);
  const tot = rows.reduce((s, r) => ({ rev: s.rev + r.revenue, exp: s.exp + r.expense }), { rev: 0, exp: 0 });
  const losers = rows.filter((r) => r.profit < 0).length;
  const href = dim === "employee" ? "/employees/{id}" : dim === "vehicle" ? "/vehicles/{id}" : dim === "group" ? "/groups/{id}" : undefined;
  const qs = (d: string) => `?dim=${d}&from=${from}&to=${to}${company ? `&company=${company}` : ""}`;

  return (
    <div>
      <PageHeader
        module="finance"
        icon="money"
        title={t("ربحية السائقين والسيارات")}
        subtitle={t("الإيراد والتكلفة لكل سائق وسيارة ومجموعة ومنصة من القيود المرحّلة")}
      />
      <div className="mb-5 flex flex-wrap gap-1 rounded-2xl bg-slate-100 p-1">
        {DIMS.map((d) => (
          <Link
            key={d.key}
            href={qs(d.key)}
            className={`flex-1 rounded-xl px-4 py-2.5 text-center text-sm font-semibold transition ${dim === d.key ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-800"}`}
          >
            {t(d.label)}
          </Link>
        ))}
      </div>
      <FinanceFilters
        t={t}
        companies={ctx.companies}
        company={company}
        mode="range"
        values={{ from, to }}
        extra={<input type="hidden" name="dim" value={dim} />}
      />
      {error && <p className="mb-4 text-sm text-coral">{error.message}</p>}
      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi module="finance" icon="income" label={t("الإيرادات الموزعة")} value={money(tot.rev)} />
        <Kpi module="finance" icon="receipt" label={t("التكاليف الموزعة")} value={money(tot.exp)} />
        <Kpi module="finance" icon="money" label={t("صافي الربح")} value={money(tot.rev - tot.exp)} negative={tot.rev < tot.exp} />
        <Kpi module="finance" icon="bad" label={t("عدد الخاسرين")} value={`${losers} / ${rows.length}`} negative={losers > 0} />
      </div>
      <DataTable
        lang={lang}
        currency={t("د.ك")}
        exportName={`profitability-${dim}`}
        rows={rows}
        columns={[
          { key: "name", label: t("الاسم"), bold: true, href },
          { key: "revenue", label: t("الإيراد"), type: "money" },
          { key: "expense", label: t("التكلفة"), type: "money" },
          { key: "profit", label: t("صافي الربح"), type: "money" },
          { key: "margin", label: t("الهامش"), type: "ltr" },
          { key: "result", label: t("النتيجة"), type: "badge", badges: { profit: { label: t("رابح"), tone: "green" }, loss: { label: t("خاسر"), tone: "red" } } },
        ]}
        filters={[{ key: "result", label: t("النتيجة"), options: [{ value: "profit", label: t("رابح") }, { value: "loss", label: t("خاسر") }] }]}
      />
    </div>
  );
}
