import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { requireCap } from "@/lib/auth";
import { getI18n } from "@/lib/i18n";
import { pickCompany, sp1, todayIso } from "@/lib/gl";
import { allEmployeeTotals } from "@/lib/statement";
import { ButtonLink, Kpi, PageHeader } from "@/components/ui";
import { FinanceFilters } from "@/components/FinanceFilters";
import { DataTable } from "@/components/DataTable";

export default async function LedgersPage({ searchParams }: PageProps<"/finance/ledgers">) {
  const ctx = await requireCap("ledger.view");
  const sp = await searchParams;
  const { t, lang, money } = await getI18n();
  const supabase = await createClient();
  const kind = sp1(sp, "kind") === "party" ? "party" : "employee";
  const company = pickCompany(sp, ctx.companies);
  const from = sp1(sp, "from") || `${new Date().getFullYear()}-01-01`;
  const to = sp1(sp, "to") || todayIso();
  let tot: { holder_id: string; opening: number; debit: number; credit: number }[] = [];
  let error = "";
  if (kind === "employee") {
    const all = await allEmployeeTotals(supabase, company, from, to);
    tot = all.rows.map(({ id, ...r }) => ({ holder_id: id, ...r }));
    error = all.errors[0] ?? "";
  } else {
    const r = await supabase.rpc("subledger_totals", { p_kind: kind, p_company: company, p_from: from, p_to: to });
    tot = r.data ?? [];
    error = r.error?.message ?? "";
  }
  const ids = tot.map((r) => r.holder_id);

  const info = new Map<string, { name: string; sub: string; group?: string }>();
  if (ids.length && kind === "employee") {
    const { data: e } = await supabase
      .from("employees")
      .select("id, full_name_ar, full_name_en, employee_no, job_type, driver_groups!employees_group_fk(name)")
      .limit(10000);
    for (const x of e ?? [])
      info.set(x.id, {
        name: lang === "en" ? x.full_name_en || x.full_name_ar : x.full_name_ar,
        sub: x.employee_no ?? "",
        group: (x.driver_groups as unknown as { name: string } | null)?.name ?? "",
      });
  } else if (ids.length) {
    const { data: p } = await supabase.from("parties").select("id, name, name_en, kind").in("id", ids);
    for (const x of p ?? []) info.set(x.id, { name: lang === "en" ? x.name_en || x.name : x.name, sub: x.kind });
  }
  const rows = tot
    .map((r) => {
      const close = Number(r.opening) + Number(r.debit) - Number(r.credit);
      return {
        id: r.holder_id,
        name: info.get(r.holder_id)?.name ?? "—",
        no: info.get(r.holder_id)?.sub ?? "",
        group: info.get(r.holder_id)?.group ?? "",
        opening: Number(r.opening),
        debit: Number(r.debit),
        credit: Number(r.credit),
        closing: Math.round(close * 1000) / 1000,
        side: Math.abs(close) < 0.0005 ? "zero" : close > 0 ? "dr" : "cr",
      };
    })
    .sort((a, b) => Math.abs(b.closing) - Math.abs(a.closing));
  const owed = rows.filter((r) => r.closing > 0).reduce((s, r) => s + r.closing, 0);
  const owing = rows.filter((r) => r.closing < 0).reduce((s, r) => s - r.closing, 0);
  const qs = (k: string) => `/finance/ledgers?kind=${k}&from=${from}&to=${to}${company ? `&company=${company}` : ""}`;

  return (
    <div>
      <PageHeader
        module="finance"
        icon="wallet"
        title={t("الذمم المدينة والدائنة")}
        subtitle={t("حساب مستقل لكل سائق وموظف وجهة: الرصيد الافتتاحي والحركات والرصيد النهائي")}
        actions={
          <>
            {ctx.has("je.create") && <ButtonLink href="/finance/employee-txn" variant="secondary" icon="journal">{t("حركة على حساب موظف")}</ButtonLink>}
            {ctx.has("voucher.issue") && <ButtonLink href="/finance/vouchers/receipt" icon="plus">{t("سند قبض")}</ButtonLink>}
          </>
        }
      />
      <div className="mb-5 flex flex-wrap gap-1 rounded-2xl bg-slate-100 p-1">
        {[["employee", t("السائقون والموظفون")], ["party", t("الموردون والمنصات والعملاء")]].map(([k, l]) => (
          <Link key={k} href={qs(k)} className={`flex-1 rounded-xl px-4 py-2.5 text-center text-sm font-semibold ${kind === k ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-800"}`}>
            {l}
          </Link>
        ))}
      </div>
      <FinanceFilters t={t} companies={ctx.companies} company={company} mode="range" values={{ from, to }} extra={<input type="hidden" name="kind" value={kind} />} />
      {error && <p className="mb-4 text-sm text-coral">{error}</p>}
      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Kpi module="finance" icon="up" label={kind === "employee" ? t("مستحق للشركة على السائقين والموظفين") : t("ذمم مدينة (لنا)")} value={money(owed)} />
        <Kpi module="finance" icon="dn" label={kind === "employee" ? t("مستحق للسائقين والموظفين") : t("ذمم دائنة (علينا)")} value={money(owing)} negative={owing > 0} />
        <Kpi module="finance" icon="employees" label={t("حسابات لها حركة")} value={rows.length} />
      </div>
      <DataTable
        lang={lang}
        currency={t("د.ك")}
        exportName={`subledger-${kind}`}
        rows={rows}
        columns={[
          { key: "name", label: t("الاسم"), href: kind === "party" ? `/finance/ledgers/party/{id}?from=${from}&to=${to}` : `/finance/ledgers/employee/{id}${sp1(sp, "from") || sp1(sp, "to") ? `?from=${from}&to=${to}` : ""}`, bold: true },
          { key: "no", label: kind === "employee" ? t("الرقم الوظيفي") : t("النوع"), type: "ltr" },
          ...(kind === "employee" ? [{ key: "group", label: t("المجموعة") }] : []),
          { key: "opening", label: t("الرصيد الافتتاحي"), type: "money" as const },
          { key: "debit", label: t("مدين"), type: "money" as const },
          { key: "credit", label: t("دائن"), type: "money" as const },
          { key: "closing", label: t("الرصيد النهائي"), type: "money" as const },
          {
            key: "side",
            label: t("الحالة"),
            type: "badge" as const,
            badges: { dr: { label: t("عليه للشركة"), tone: "amber" }, cr: { label: t("له على الشركة"), tone: "blue" }, zero: { label: t("مسدَّد"), tone: "green" } },
          },
        ]}
        filters={[{ key: "side", label: t("الحالة"), options: [{ value: "dr", label: t("عليه للشركة") }, { value: "cr", label: t("له على الشركة") }, { value: "zero", label: t("مسدَّد") }] }]}
      />
    </div>
  );
}
