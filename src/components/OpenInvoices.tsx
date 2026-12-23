import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getCtx } from "@/lib/auth";
import { getI18n } from "@/lib/i18n";
import { accLabel, loadGl, todayIso } from "@/lib/gl";
import { PaySource } from "@/components/PaySource";
import { PAY_METHODS, paysDirectly } from "@/lib/spend";
import { proofLabels, type OpenInvoice } from "@/lib/invoices";
import { settleInvoice } from "@/app/(app)/finance/invoices/actions";
import { Field, btnCls, inputCls } from "./ui";
import { Icon } from "./Icon";
import { ScanUpload } from "./ScanUpload";
import { SubmitButton } from "./SubmitButton";

/** Invoices still to be collected or paid, each with its button. */
export async function OpenInvoices({ rows, sales, names }: { rows: OpenInvoice[]; sales: boolean; names?: Map<string, string> }) {
  const ctx = await getCtx();
  const { t, lang, money, date } = await getI18n();
  if (!rows.length)
    return <p className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">{sales ? t("لا توجد فواتير بانتظار التحصيل.") : t("لا توجد فواتير بانتظار الدفع.")}</p>;
  const cash = (await loadGl(await createClient())).postable.filter((a) => a.is_cash);
  const canSettle = sales ? ctx.has("voucher.issue") : paysDirectly(ctx);
  const today = todayIso();
  return (
    <ul className="grid gap-3">
      {rows.map((i) => (
        <li key={i.id} className="rounded-2xl border border-slate-200 p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Link href={`/finance/invoices/${i.id}`} className="min-w-0 flex-1">
              <span className="block truncate font-bold text-slate-900 hover:underline">{names?.get(i.party_id) ?? (i.description || <bdi>{i.reference || i.serial}</bdi>)}</span>
              <span className="block text-xs text-slate-500">
                <bdi>{i.reference || i.serial}</bdi> · <bdi>{date(i.invoice_date)}</bdi>
                {i.due_date && (i.due_date < today ? <b className="text-rose-700"> · {t("متأخرة من")} <bdi>{date(i.due_date)}</bdi></b> : <> · {t("تستحق")} <bdi>{date(i.due_date)}</bdi></>)}
              </span>
            </Link>
            <span className="num text-xl font-extrabold text-slate-900">{money(i.left_amount)}</span>
          </div>
          {canSettle && (
            <details className="mt-3">
              <summary className={`${btnCls} h-11 w-full cursor-pointer list-none justify-center sm:w-auto [&::-webkit-details-marker]:hidden`}>
                <Icon name="cash" className="h-4 w-4" /> {sales ? t("حصّل") : t("ادفع")}
              </summary>
              <form action={settleInvoice} className="mt-3 grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-3 md:grid-cols-4 md:items-end">
                <input type="hidden" name="id" value={i.id} />
                <input type="hidden" name="voucher_date" value={today} />
                <Field label={t("المبلغ (د.ك)")}><input name="amount" required inputMode="decimal" defaultValue={Number(i.left_amount)} className={`${inputCls} num font-semibold`} /></Field>
                <Field label={sales ? t("إلى حساب") : t("من حساب")}>
                  {sales ? (
                    <select name="cash_account_id" required className={inputCls}>{cash.map((a) => <option key={a.id} value={a.id}>{accLabel(a, lang)}</option>)}</select>
                  ) : (
                    <PaySource name="cash_account_id" accounts={cash} />
                  )}
                </Field>
                <Field label={t("طريقة الدفع")}>
                  <select name="method" className={inputCls}>{Object.entries(PAY_METHODS).map(([k, l]) => <option key={k} value={k}>{t(l)}</option>)}</select>
                </Field>
                {ctx.can("finance", "create") && <div className="col-span-2 md:col-span-4"><ScanUpload small labels={proofLabels(t)} /></div>}
                <SubmitButton className={`${btnCls} col-span-2 h-11 justify-center md:col-span-4`}>{sales ? t("تأكيد التحصيل") : t("تأكيد الدفع")}</SubmitButton>
              </form>
            </details>
          )}
        </li>
      ))}
    </ul>
  );
}
