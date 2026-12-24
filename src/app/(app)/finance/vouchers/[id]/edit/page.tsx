import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getCtx } from "@/lib/auth";
import { getI18n } from "@/lib/i18n";
import { finOptions, withCurrent } from "@/lib/fin-options";
import { accLabel, sp1 } from "@/lib/gl";
import { PAY_METHODS } from "@/lib/spend";
import { canEditVoucher } from "@/lib/entry-edit";
import { PaySource } from "@/components/PaySource";
import { RecordElsewhere } from "@/components/RecordElsewhere";
import { SubmitButton } from "@/components/SubmitButton";
import { Card, Field, Flash, PageHeader, btnCls, inputCls } from "@/components/ui";
import { editVoucher } from "../../../spend-actions";

/** Correct a payment or a receipt: same number, its entry changes with it, and the change is written in the history. */
export default async function EditVoucher({ params, searchParams }: PageProps<"/finance/vouchers/[id]/edit">) {
  const ctx = await getCtx();
  const { id } = await params;
  const sp = await searchParams;
  const { t, lang } = await getI18n();
  const supabase = await createClient();
  const { data: v } = await supabase.from("vouchers").select("*, employees(full_name_ar, full_name_en), parties(name, name_en)").eq("id", id).maybeSingle();
  if (!v) return <RecordElsewhere table="vouchers" id={id} back={`/finance/vouchers/${id}/edit`} />;
  if (!canEditVoucher(ctx, v)) redirect(`/finance/vouchers/${id}`);
  const [o, { data: paidBy }, { count: used }] = await Promise.all([
    finOptions(lang),
    supabase.from("journal_lines").select("card_id").eq("entry_id", v.entry_id).not("card_id", "is", null).limit(1),
    supabase.from("voucher_allocations").select("id", { count: "exact", head: true }).eq("voucher_id", id),
  ]);
  const pay = v.type === "payment";
  const byInvoice = !!v.invoice_id || !!used, byRequest = !!v.request_id;
  const fixed = byInvoice || byRequest;
  const cash = o.gl.all.filter((a) => a.is_cash && ((a.is_postable && a.is_active) || a.id === v.cash_account_id));
  const counters = o.gl.all.filter((a) => a.id === v.counter_account_id || (a.is_postable && a.is_active && !a.is_cash));
  const groups = [
    { label: t("المصروفات"), list: counters.filter((a) => a.type === "expense") },
    { label: t("الإيرادات"), list: counters.filter((a) => a.type === "revenue") },
    { label: t("أخرى"), list: counters.filter((a) => a.type !== "expense" && a.type !== "revenue") },
  ];
  const name = (r: { full_name_ar?: string; full_name_en?: string | null; name?: string; name_en?: string | null }) =>
    lang === "en" ? r.full_name_en || r.name_en || r.full_name_ar || r.name! : (r.full_name_ar ?? r.name!);
  // a payee copied from the employee or the party follows them when they change
  const ownPayee = v.payee_name && v.payee_name !== v.employees?.full_name_ar && v.payee_name !== v.parties?.name ? v.payee_name : "";
  const employees = withCurrent(o.employees, [v.employees && { value: v.employee_id, label: name(v.employees) }]);
  const parties = withCurrent(o.parties, [v.parties && { value: v.party_id, label: name(v.parties) }]);
  const keep = (field: string, value: string | null, label: string) => (
    <><input type="hidden" name={field} value={value ?? ""} /><input readOnly value={label} className={`${inputCls} bg-slate-50 text-slate-500`} /></>
  );
  const acc = o.gl.byId.get(v.counter_account_id);

  return (
    <div className="mx-auto max-w-4xl">
      <Link href={`/finance/vouchers/${id}`} className="mb-4 inline-block text-sm font-medium text-brand hover:underline">← <span dir="ltr">{v.voucher_no}</span></Link>
      <PageHeader module="finance" icon="receipt" title={`${t("تعديل السند")} ${v.voucher_no}`} subtitle={t("رقم السند بيفضل زي ما هو، والقيد بيتعدل معاه، والتعديل بيتسجل باسمك")} />
      <Flash error={sp1(sp, "error") || undefined} />
      {fixed && (
        <p className="mb-4 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          {byRequest ? t("السند تابع لطلب صرف، فالمبلغ والبند والمستلم ثابتين") : t("السند مربوط بفاتورة، فالجهة والحساب ثابتين")}
        </p>
      )}
      <form action={editVoucher}>
        <input type="hidden" name="id" value={id} />
        <Card title={t("بيانات السند")}>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Field label={t("التاريخ") + " *"}><input type="date" name="voucher_date" required defaultValue={v.voucher_date} className={inputCls} /></Field>
            <Field label={t("المبلغ (د.ك)") + " *"}>
              <input name="amount" required inputMode="decimal" readOnly={byRequest} defaultValue={String(Number(v.amount))} className={`${inputCls} num text-lg font-semibold ${byRequest ? "bg-slate-50 text-slate-500" : ""}`} />
            </Field>
            <Field label={(pay ? t("صُرف من") : t("إلى حساب")) + " *"}>
              {pay ? (
                <PaySource name="cash_account_id" accounts={cash} defaultValue={paidBy?.[0]?.card_id ?? v.cash_account_id} />
              ) : (
                <select name="cash_account_id" required defaultValue={v.cash_account_id} className={inputCls}>
                  {cash.map((a) => <option key={a.id} value={a.id}>{o.acc(a).label}</option>)}
                </select>
              )}
            </Field>
            <Field label={t("الحساب المقابل") + " *"}>
              {fixed ? keep("counter_account_id", v.counter_account_id, `${acc?.code} · ${accLabel(acc, lang)}`) : (
                <select name="counter_account_id" required defaultValue={v.counter_account_id} className={inputCls}>
                  {groups.filter((g) => g.list.length).map((g) => (
                    <optgroup key={g.label} label={g.label}>{g.list.map((a) => <option key={a.id} value={a.id}>{o.acc(a).label}</option>)}</optgroup>
                  ))}
                </select>
              )}
            </Field>
            <Field label={t("الموظف / السائق")}>
              {fixed ? keep("employee_id", v.employee_id, v.employees ? name(v.employees) : "—") : (
                <select name="employee_id" defaultValue={v.employee_id ?? ""} className={inputCls}>
                  <option value="">—</option>
                  {employees.map((e) => <option key={e.value} value={e.value}>{e.label}</option>)}
                </select>
              )}
            </Field>
            <Field label={t("المورد أو الجهة")}>
              {fixed ? keep("party_id", v.party_id, v.parties ? name(v.parties) : "—") : (
                <select name="party_id" defaultValue={v.party_id ?? ""} className={inputCls}>
                  <option value="">—</option>
                  {parties.map((e) => <option key={e.value} value={e.value}>{e.label}</option>)}
                </select>
              )}
            </Field>
            <Field label={pay ? t("اسم المستلم (إن لم يكن مسجلاً)") : t("استُلم من")}><input name="payee_name" defaultValue={ownPayee} className={inputCls} /></Field>
            <Field label={t("طريقة الدفع")}>
              <select name="method" defaultValue={v.method} className={inputCls}>
                {Object.entries(PAY_METHODS).map(([k, l]) => <option key={k} value={k}>{t(l)}</option>)}
              </select>
            </Field>
            <Field label={t("رقم الشيك أو التحويل")}><input name="reference" defaultValue={v.reference ?? ""} className={inputCls} /></Field>
            <Field label={t("مركز التكلفة")}>
              <select name="cost_center_id" defaultValue={v.cost_center_id ?? ""} className={inputCls}>
                <option value="">—</option>
                {o.costCenters.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
              </select>
            </Field>
            <Field label={t("البيان") + " *"} className="md:col-span-2"><input name="description" required defaultValue={v.description} className={inputCls} /></Field>
            <Field label={t("سبب التعديل (اختياري)")} className="md:col-span-2"><input name="reason" className={inputCls} /></Field>
          </div>
        </Card>
        <div className="flex justify-end"><SubmitButton className={btnCls}>{t("حفظ التعديل")}</SubmitButton></div>
      </form>
    </div>
  );
}
