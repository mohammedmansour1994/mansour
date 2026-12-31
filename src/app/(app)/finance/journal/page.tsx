import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { requirePerm } from "@/lib/auth";
import { getI18n } from "@/lib/i18n";
import { SOURCE_LABELS, STATUS_BADGES, lastMonths, pickCompany, sp1, todayIso } from "@/lib/gl";
import { ButtonLink, Flash, PageHeader } from "@/components/ui";
import { FinanceFilters } from "@/components/FinanceFilters";
import { JournalTable, type EntryTools } from "@/components/JournalTable";
import { canDeleteEntry, canEditEntry, canEditVoucher, deleteLabels, deletedPairs } from "@/lib/entry-edit";
import { Icon } from "@/components/Icon";
import { FxHead } from "@/components/fx/Fx";
import { EntryList } from "@/components/fx/EntryList";
import { EntryView } from "@/components/fx/EntryView";

export default async function JournalList({ searchParams }: PageProps<"/finance/journal">) {
  const ctx = await requirePerm("finance", "view");
  const sp = await searchParams;
  const { t, lang, money, date } = await getI18n();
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
  const { data: found } = await q;
  // a deleted entry and the one that undid it are left out, unless deleted entries are what was asked for
  const gone = status ? new Set<string>() : deletedPairs(found ?? []);
  const data = (found ?? []).filter((e) => !gone.has(e.id));
  // the total is stored when an entry is sent; a draft's amount is the sum of its lines
  const { data: draftLines } = data.some((e) => e.status === "draft")
    ? await supabase.from("journal_lines").select("entry_id, debit, journal_entries!inner(status)").eq("journal_entries.status", "draft").gt("debit", 0).limit(10000)
    : { data: [] };
  const drafts = new Map<string, number>();
  for (const l of draftLines ?? []) drafts.set(l.entry_id, (drafts.get(l.entry_id) ?? 0) + Number(l.debit));
  const cname = new Map(ctx.companies.map((c) => [c.id, lang === "en" ? c.name_en || c.name : c.name]));

  const badges = Object.fromEntries(Object.entries(STATUS_BADGES).map(([k, v]) => [k, { label: t(v.label), tone: v.tone }]));
  const amountOf = (e: { id: string; status: string; total: number }) => Math.round((e.status === "draft" ? (drafts.get(e.id) ?? 0) : Number(e.total)) * 1000) / 1000;
  const rows = data.map((e) => ({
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

  // one entry open beside the list
  const keep = new URLSearchParams(Object.entries({ from: sp1(sp, "from"), to: sp1(sp, "to"), status }).filter(([, v]) => v) as [string, string][]).toString();
  const asked = sp1(sp, "e"), open = /^[0-9a-f-]{36}$/i.test(asked) ? asked : asked ? rows[0]?.id : "";
  if (open) {
    return (
      <div className="fx">
        <FxHead title={t("إدارة القيود")} sub={`${date(from)} – ${date(to)}`} actions={<Link href={`/finance/journal${keep ? `?${keep}` : ""}`}><Icon name="sheet" /> {t("عرض الجدول الكامل")}</Link>}>
          <form className="fx-flt">
            <input type="hidden" name="e" value="first" />
            <label>{t("من")}<input type="date" name="from" defaultValue={from} /></label>
            <label>{t("إلى")}<input type="date" name="to" defaultValue={to} /></label>
            <label>{t("الحالة")}<select name="status" defaultValue={status}><option value="">{t("كل الحالات")}</option>{Object.entries(STATUS_BADGES).map(([k, v]) => <option key={k} value={k}>{t(v.label)}</option>)}</select></label>
            <button className="fx-go">{t("عرض")}</button>
          </form>
        </FxHead>
        <div className="fx-split">
          <EntryList
            on={open} query={keep}
            items={rows.map((r) => ({ id: r.id, no: r.no, date: date(r.date), description: r.description, reference: r.reference, source: r.source, amount: money(r.total), status: t(STATUS_BADGES[r.status].label) }))}
            L={{ title: t("القيود"), search: t("ابحث برقم أو بيان أو مبلغ"), all: t("كل المصادر"), more: t("عرض المزيد"), none: t("لا توجد قيود."), source: t("المصدر") }}
          />
          <div className="min-w-0">
            <Link className="fx-back mb-3 inline-flex min-h-11 items-center gap-2" href={`/finance/journal${keep ? `?${keep}` : ""}`}><Icon name={lang === "ar" ? "right" : "left"} className="h-4 w-4" /> {t("القيود اليومية")}</Link>
            <EntryView key={open} id={open} sp={sp} back={`/finance/journal?${keep}${keep ? "&" : ""}e=${open}`} />
          </div>
        </div>
      </div>
    );
  }

  // what can be done to each entry from its own row; the database checks it again
  const tools: Record<string, EntryTools> = {};
  for (const e of data) {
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
      del: canDeleteEntry(ctx, e, v, inv),
    };
  }

  return (
    <div>
      <PageHeader
        module="finance"
        icon="journal"
        title={t("القيود اليومية")}
        subtitle={t("القيود تتسجل لوحدها من الفواتير والدفع والتحصيل")}
        actions={rows.length ? <ButtonLink href={`/finance/journal?${keep}${keep ? "&" : ""}e=first`} variant="secondary" icon="sheet">{t("القائمة والتفاصيل")}</ButtonLink> : undefined}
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
          actions: t("الإجراءات"), edit: t("تعديل"), del: t("حذف"), save: t("حفظ"), close: t("رجوع"), full: t("تعديل الحسابات والتفاصيل"),
          date: t("التاريخ"), amount: t("المبلغ"), description: t("البيان"), reference: t("المرجع"), saving: t("جارٍ الحفظ…"),
        }}
        deleteLabels={deleteLabels(t)}
        lang={lang}
        currency={t("د.ك")}
        exportName="journal"
        rows={rows}
        columns={[
          { key: "no", label: t("رقم القيد"), href: `/finance/journal?${keep}${keep ? "&" : ""}e={id}`, type: "ltr" },
          { key: "date", label: t("التاريخ"), type: "date" },
          { key: "description", label: t("البيان"), bold: true, href: `/finance/journal?${keep}${keep ? "&" : ""}e={id}` },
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
