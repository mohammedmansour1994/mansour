import { createClient } from "@/lib/supabase/server";
import { requirePerm } from "@/lib/auth";
import { getI18n } from "@/lib/i18n";
import { SOURCE_LABELS, STATUS_BADGES, lastMonths, pickCompany, sp1, todayIso } from "@/lib/gl";
import { ButtonLink, Flash, PageHeader } from "@/components/ui";
import { FinanceFilters } from "@/components/FinanceFilters";
import { DataTable } from "@/components/DataTable";

export default async function JournalList({ searchParams }: PageProps<"/finance/journal">) {
  const ctx = await requirePerm("finance", "view");
  const sp = await searchParams;
  const { t, lang } = await getI18n();
  const supabase = await createClient();
  const company = pickCompany(sp, ctx.companies);
  const from = sp1(sp, "from") || lastMonths(3)[0].from;
  const to = sp1(sp, "to") || todayIso();
  const status = sp1(sp, "status");

  let q = supabase
    .from("journal_entries")
    .select("id, entry_no, entry_date, description, reference, source, status, total, company_id, approved_levels, required_levels")
    .gte("entry_date", from)
    .lte("entry_date", to)
    .order("entry_date", { ascending: false })
    .order("entry_no", { ascending: false })
    .limit(5000);
  if (company) q = q.eq("company_id", company);
  if (status) q = q.eq("status", status);
  const { data } = await q;
  const cname = new Map(ctx.companies.map((c) => [c.id, lang === "en" ? c.name_en || c.name : c.name]));

  const badges = Object.fromEntries(Object.entries(STATUS_BADGES).map(([k, v]) => [k, { label: t(v.label), tone: v.tone }]));
  const rows = (data ?? []).map((e) => ({
    id: e.id,
    no: `#${e.entry_no}`,
    date: e.entry_date,
    description: e.description,
    reference: e.reference ?? "",
    source: t(SOURCE_LABELS[e.source] ?? e.source),
    company: cname.get(e.company_id) ?? "",
    total: Number(e.total),
    approvals: e.required_levels ? `${e.approved_levels}/${e.required_levels}` : "—",
    status: e.status,
  }));

  return (
    <div>
      <PageHeader
        module="finance"
        icon="journal"
        title={t("القيود اليومية")}
        subtitle={t("كل حركة مالية قيد مزدوج: مدين ودائن، يمر بالاعتماد ثم الترحيل")}
        actions={
          ctx.can("finance", "create") && (
            <ButtonLink href="/finance/journal/new" icon="plus">{t("قيد جديد")}</ButtonLink>
          )
        }
      />
      <Flash error={sp1(sp, "error") || undefined} />
      <FinanceFilters
        t={t}
        companies={ctx.companies}
        company={company}
        mode="range"
        values={{ from, to }}
        extra={
          <select name="status" defaultValue={status} className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm">
            <option value="">{t("كل الحالات")}</option>
            {Object.entries(STATUS_BADGES).map(([k, v]) => (
              <option key={k} value={k}>{t(v.label)}</option>
            ))}
          </select>
        }
      />
      <DataTable
        lang={lang}
        currency={t("د.ك")}
        exportName="journal"
        rows={rows}
        columns={[
          { key: "no", label: t("رقم القيد"), href: "/finance/journal/{id}", type: "ltr" },
          { key: "date", label: t("التاريخ"), type: "date" },
          { key: "description", label: t("البيان"), bold: true, href: "/finance/journal/{id}" },
          { key: "reference", label: t("المرجع"), type: "ltr" },
          { key: "source", label: t("المصدر") },
          ...(ctx.companies.length > 1 ? [{ key: "company", label: t("الشركة") }] : []),
          { key: "total", label: t("المبلغ"), type: "money" as const },
          { key: "approvals", label: t("الاعتمادات"), type: "ltr" as const },
          { key: "status", label: t("الحالة"), type: "badge" as const, badges },
        ]}
        filters={[
          { key: "source", label: t("المصدر"), options: [...new Set(rows.map((r) => r.source))].map((s) => ({ value: s, label: s })) },
        ]}
      />
    </div>
  );
}
