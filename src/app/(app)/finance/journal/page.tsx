import { createClient } from "@/lib/supabase/server";
import { requirePerm } from "@/lib/auth";
import { getI18n } from "@/lib/i18n";
import { SOURCE_LABELS, STATUS_BADGES, lastMonths, pickCompany, sp1, todayIso } from "@/lib/gl";
import { Flash, PageHeader } from "@/components/ui";
import { FinanceFilters } from "@/components/FinanceFilters";
import { JournalTable, type EntryTools } from "@/components/JournalTable";
import { canCancelEntry, canEditEntry, canEditVoucher } from "@/lib/entry-edit";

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
    .select("id, entry_no, entry_date, description, reference, source, status, total, company_id, source_id, reverses_entry_id, vouchers!vouchers_entry_id_fkey(id, type, status, description, reference, request_id), invoices!invoices_entry_id_fkey(id, status), journal_lines(count)")
    .gte("entry_date", from)
    .lte("entry_date", to)
    .order("entry_date", { ascending: false })
    .order("entry_no", { ascending: false })
    .limit(5000);
  if (company) q = q.eq("company_id", company);
  if (status) q = q.eq("status", status);
  const { data } = await q;
  // the total is stored when an entry is sent; a draft's amount is the sum of its lines
  const { data: draftLines } = data?.some((e) => e.status === "draft")
    ? await supabase.from("journal_lines").select("entry_id, debit, journal_entries!inner(status)").eq("journal_entries.status", "draft").gt("debit", 0).limit(10000)
    : { data: [] };
  const drafts = new Map<string, number>();
  for (const l of draftLines ?? []) drafts.set(l.entry_id, (drafts.get(l.entry_id) ?? 0) + Number(l.debit));
  const cname = new Map(ctx.companies.map((c) => [c.id, lang === "en" ? c.name_en || c.name : c.name]));

  const badges = Object.fromEntries(Object.entries(STATUS_BADGES).map(([k, v]) => [k, { label: t(v.label), tone: v.tone }]));
  const amountOf = (e: { id: string; status: string; total: number }) => Math.round((e.status === "draft" ? (drafts.get(e.id) ?? 0) : Number(e.total)) * 1000) / 1000;
  const rows = (data ?? []).map((e) => ({
    id: e.id,
    no: `#${e.entry_no}`,
    date: e.entry_date,
    description: e.description,
    reference: e.reference ?? "",
    source: t(SOURCE_LABELS[e.source] ?? e.source),
    company: cname.get(e.company_id) ?? "",
    total: amountOf(e),
    amount: String(amountOf(e)),
    status: e.status,
  }));

  // what can be done to each entry from its own row; the database checks it again
  const tools: Record<string, EntryTools> = {};
  for (const e of data ?? []) {
    const v = e.vouchers[0], inv = e.invoices[0];
    const isVoucher = v && v.status === "issued", isInvoice = inv && inv.status === "active";
    const edit = isVoucher ? canEditVoucher(ctx, v) : isInvoice ? ctx.can("finance", "edit") : !v && !inv && canEditEntry(ctx, e);
    tools[e.id] = {
      // an invoice has its own form: items, discount and tax
      edit: !edit ? null : isInvoice ? `/finance/invoices/${inv.id}/edit` : isVoucher ? `/finance/vouchers/${v.id}/edit` : `/finance/journal/${e.id}/edit`,
      inline: !!edit && !isInvoice,
      amount: isVoucher ? !v.request_id : (e.journal_lines[0]?.count ?? 0) === 2,
      description: isVoucher ? v.description : e.description,
      reference: (isVoucher ? v.reference : e.reference) ?? "",
      cancel: canCancelEntry(ctx, e, v, inv),
    };
  }

  return (
    <div>
      <PageHeader
        module="finance"
        icon="journal"
        title={t("القيود اليومية")}
        subtitle={t("القيود تتسجل لوحدها من الفواتير والدفع والتحصيل")}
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
      <JournalTable
        tools={tools}
        labels={{
          actions: t("الإجراءات"), edit: t("تعديل"), cancel: t("إلغاء القيد"), save: t("حفظ"), close: t("رجوع"), confirm: t("تأكيد الإلغاء"), full: t("تعديل الحسابات والتفاصيل"),
          date: t("التاريخ"), amount: t("المبلغ"), description: t("البيان"), reference: t("المرجع"), reason: t("السبب (اختياري)"), saving: t("جارٍ الحفظ…"),
          draft: t("المسودة هتتمسح نهائياً."), waiting: t("القيد هيرجع مسودة ومش هينزل في الحسابات."), posted: t("هينزل قيد عكسي بتاريخ النهارده، والقيد الأصلي يفضل ظاهر في السجل."),
          voucher: t("السند هيتلغي ومعاه قيده بقيد عكسي، ويفضل ظاهر في السجل."), invoice: t("الفاتورة هتتلغي ومعاها قيدها."),
        }}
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
          { key: "status", label: t("الحالة"), type: "badge" as const, badges },
        ]}
        filters={[
          { key: "source", label: t("المصدر"), options: [...new Set(rows.map((r) => r.source))].map((s) => ({ value: s, label: s })) },
        ]}
      />
    </div>
  );
}
