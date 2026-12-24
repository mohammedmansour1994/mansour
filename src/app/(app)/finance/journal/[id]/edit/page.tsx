import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requirePerm } from "@/lib/auth";
import { getI18n } from "@/lib/i18n";
import { finOptions, withCurrent } from "@/lib/fin-options";
import { sp1 } from "@/lib/gl";
import { canEditEntry } from "@/lib/entry-edit";
import { cardLabel, getCards } from "@/lib/cards";
import { EntryLines } from "@/components/EntryLines";
import { RecordElsewhere } from "@/components/RecordElsewhere";
import { SubmitButton } from "@/components/SubmitButton";
import { Card, Field, Flash, PageHeader, btnCls, inputCls } from "@/components/ui";
import { editEntry } from "../../../actions";

/** Correct an entry in place: same number, and the change is written in its history. */
export default async function EditEntry({ params, searchParams }: PageProps<"/finance/journal/[id]/edit">) {
  const ctx = await requirePerm("finance", "create");
  const { id } = await params;
  const sp = await searchParams;
  const { t, lang } = await getI18n();
  const supabase = await createClient();
  const { data: e } = await supabase.from("journal_entries").select("*").eq("id", id).maybeSingle();
  if (!e) return <RecordElsewhere table="journal_entries" id={id} back={`/finance/journal/${id}/edit`} />;
  if (!canEditEntry(ctx, e)) redirect(`/finance/journal/${id}`);
  const [o, cards, { data: lines }] = await Promise.all([
    finOptions(lang),
    getCards(),
    supabase.from("journal_lines").select("*, employees(full_name_ar, full_name_en), parties(name, name_en)").eq("entry_id", id).order("line_no"),
  ]);
  const rows = lines ?? [];
  const usedAcc = new Set(rows.map((l) => l.account_id));
  const usedCard = new Set(rows.map((l) => l.card_id));
  const accs = o.gl.all.filter((a) => (a.is_postable && a.is_active) || usedAcc.has(a.id));
  const group = (label: string, list: typeof accs) => ({ label, list: list.map(o.acc) });
  const accounts = [
    group(t("البنوك والصناديق"), accs.filter((a) => a.is_cash)),
    { label: t("البطاقات"), list: cards.filter((c) => c.is_active || usedCard.has(c.id)).map((c) => ({ value: c.id, label: cardLabel(c) })) },
    group(t("المصروفات"), accs.filter((a) => a.type === "expense")),
    group(t("الإيرادات"), accs.filter((a) => a.type === "revenue")),
    group(t("أخرى"), accs.filter((a) => !a.is_cash && a.type !== "expense" && a.type !== "revenue")),
  ].filter((g) => g.list.length);

  return (
    <div className="mx-auto max-w-4xl">
      <Link href={`/finance/journal/${id}`} className="mb-4 inline-block text-sm font-medium text-brand hover:underline">← {t("قيد رقم")} #{e.entry_no}</Link>
      <PageHeader module="finance" icon="journal" title={`${t("تعديل قيد رقم")} #${e.entry_no}`} subtitle={t("رقم القيد بيفضل زي ما هو، والتعديل بيتسجل باسمك في سجل القيد")} />
      <Flash error={sp1(sp, "error") || undefined} />
      <form action={editEntry}>
        <input type="hidden" name="id" value={id} />
        <Card title={t("البيانات الأساسية")}>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Field label={t("التاريخ") + " *"}><input type="date" name="entry_date" required defaultValue={e.entry_date} className={inputCls} /></Field>
            <Field label={t("رقم المرجع / الفاتورة")}><input name="reference" defaultValue={e.reference ?? ""} className={inputCls} /></Field>
            <Field label={t("البيان") + " *"} className="md:col-span-2"><input name="description" required defaultValue={e.description} className={inputCls} /></Field>
          </div>
        </Card>
        <Card title={t("سطور القيد")}>
          <EntryLines
            initial={rows.map((l) => ({
              id: l.id, account: l.card_id ?? l.account_id, side: Number(l.debit) > 0 ? "d" : "c", amount: String(Number(l.debit) || Number(l.credit)),
              // a line that only repeats the entry's description follows it when it changes
              employee: l.employee_id ?? "", party: l.party_id ?? "", cc: l.cost_center_id ?? "", text: l.description === e.description ? "" : (l.description ?? ""),
            }))}
            accounts={accounts}
            employees={withCurrent(o.employees, rows.map((l) => l.employees && { value: l.employee_id, label: lang === "en" ? l.employees.full_name_en || l.employees.full_name_ar : l.employees.full_name_ar }))}
            parties={withCurrent(o.parties, rows.map((l) => l.parties && { value: l.party_id, label: lang === "en" ? l.parties.name_en || l.parties.name : l.parties.name }))}
            costCenters={o.costCenters}
            needs={Object.fromEntries(accs.filter((a) => a.subledger).map((a) => [a.id, a.subledger!]))}
            labels={{
              debit: t("مدين"), credit: t("دائن"), account: t("الحساب"), amount: t("المبلغ"), employee: t("الموظف / السائق"), party: t("المورد أو الجهة"), cc: t("مركز التكلفة"),
              note: t("البيان"), side: t("النوع"), add: t("إضافة سطر"), remove: t("حذف"), total: t("الإجمالي"), diff: t("فرق"), balanced: t("متوازن"), choose: t("اختر…"), more: t("تفاصيل أكثر"),
            }}
          />
        </Card>
        <Card>
          <Field label={t("سبب التعديل (اختياري)")}><input name="reason" className={inputCls} /></Field>
        </Card>
        <div className="flex justify-end"><SubmitButton className={btnCls}>{t("حفظ التعديل")}</SubmitButton></div>
      </form>
    </div>
  );
}
