import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getCtx } from "@/lib/auth";
import { getI18n } from "@/lib/i18n";
import type { Credit, OpenInvoice } from "@/lib/invoices";
import { applyAdvance } from "@/app/(app)/finance/invoices/actions";
import { Card, Field, btnCls, inputCls } from "./ui";
import { SubmitButton } from "./SubmitButton";

/** Payments of one party that no invoice has used yet, each with a form to use it on an invoice. */
export async function AdvanceCredits({ party, sales, invoices, back }: { party: string; sales: boolean; invoices: Pick<OpenInvoice, "id" | "serial" | "reference" | "left_amount">[]; back: string }) {
  const ctx = await getCtx();
  const { t, money, date } = await getI18n();
  const supabase = await createClient();
  const { data } = await supabase.rpc("party_credits", { p_company: ctx.company?.id, p_party: party }).eq("type", sales ? "receipt" : "payment").limit(200);
  const credits = (data ?? []) as Credit[];
  if (!credits.length) return null;
  return (
    <Card className="print:hidden" title={t("دفعات مقدمة لم تُستخدم")} subtitle={t("سندات بدون فاتورة. وزّعها على الفواتير من غير سند جديد")}>
      <ul className="grid gap-3">
        {credits.map((c) => (
          <li key={c.voucher_id} className="rounded-2xl border border-slate-200 p-4 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="min-w-0"><Link href={`/finance/vouchers/${c.voucher_id}`} className="font-semibold text-brand hover:underline"><bdi>{c.voucher_no}</bdi></Link> · {date(c.voucher_date)} <span className="block truncate text-xs text-slate-500">{c.description}</span></span>
              <span className="text-slate-500">{t("المتاح")} <b className="num text-lg text-slate-900">{money(c.left_amount)}</b></span>
            </div>
            {ctx.has("voucher.issue") && invoices.length > 0 && (
              <form action={applyAdvance} className="mt-3 flex flex-wrap items-end gap-3">
                <input type="hidden" name="voucher" value={c.voucher_id} />
                <input type="hidden" name="back" value={back} />
                {invoices.length === 1 ? <input type="hidden" name="invoice" value={invoices[0].id} /> : (
                  <Field label={t("الفاتورة")} className="min-w-52 flex-1">
                    <select name="invoice" className={inputCls}>{invoices.map((i) => <option key={i.id} value={i.id}>{i.reference || i.serial} · {Number(i.left_amount)}</option>)}</select>
                  </Field>
                )}
                <Field label={t("المبلغ (د.ك)")} className="w-36"><input name="amount" inputMode="decimal" placeholder={String(Math.min(Number(c.left_amount), Number(invoices[0].left_amount)))} className={`${inputCls} num`} /></Field>
                <SubmitButton className={`${btnCls} h-11`}>{t("استخدم على الفاتورة")}</SubmitButton>
              </form>
            )}
          </li>
        ))}
      </ul>
    </Card>
  );
}
