import { getT } from "@/lib/i18n";
import { todayIso } from "@/lib/gl";
import { saveNote } from "@/app/(app)/finance/invoices/actions";
import { Field, btnCls, inputCls } from "./ui";
import { SubmitButton } from "./SubmitButton";

/** Credit or debit note, on one invoice or straight on a party's account (then the item is chosen here). */
export async function NoteForm({ invoice, party, taxRate, accounts }: {
  invoice?: string;
  party?: { id: string; direction: "sales" | "purchase" };
  taxRate?: number;
  accounts?: { value: string; label: string }[];
}) {
  const t = await getT();
  return (
    <details className="mt-3">
      <summary className="w-fit cursor-pointer list-none rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-brand hover:bg-brand-50 [&::-webkit-details-marker]:hidden">＋ {t("إشعار جديد")}</summary>
      <form action={saveNote} className="mt-3 grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-3 md:grid-cols-3 md:items-end">
        {invoice && <input type="hidden" name="invoice" value={invoice} />}
        {party && <><input type="hidden" name="party" value={party.id} /><input type="hidden" name="direction" value={party.direction} /></>}
        <Field label={t("النوع")}>
          <select name="kind" className={inputCls}>
            <option value="reduce">{t("إشعار خصم (يقلل المطلوب)")}</option>
            <option value="add">{t("إشعار إضافة (يزود المطلوب)")}</option>
          </select>
        </Field>
        <Field label={t("المبلغ (د.ك)") + " *"}><input name="amount" required inputMode="decimal" className={`${inputCls} num font-semibold`} /></Field>
        <Field label={t("التاريخ") + " *"}><input type="date" name="note_date" required defaultValue={todayIso()} className={inputCls} /></Field>
        {accounts && (
          <Field label={t("البند") + " *"}>
            <select name="account_id" required className={inputCls}>
              <option value="">{t("اختر…")}</option>
              {accounts.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}
            </select>
          </Field>
        )}
        <Field label={t("نسبة الضريبة %")}><input name="tax_rate" inputMode="decimal" defaultValue={taxRate || ""} placeholder="0" className={`${inputCls} num`} /></Field>
        <Field label={t("السبب") + " *"}><input name="reason" required className={inputCls} /></Field>
        <SubmitButton className={`${btnCls} h-11 justify-center`}>{t("حفظ الإشعار")}</SubmitButton>
      </form>
    </details>
  );
}
