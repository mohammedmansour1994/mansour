import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { requirePerm } from "@/lib/auth";
import { getI18n } from "@/lib/i18n";
import { accLabel, loadGl, todayIso } from "@/lib/gl";
import { settlement } from "@/lib/invoices";
import { PAY_METHODS } from "@/lib/spend";
import { saveParty } from "@/app/(app)/finance/spend-actions";
import { settleInvoice } from "@/app/(app)/finance/invoices/actions";
import { ButtonLink, Card, Field, Flash, Kpi, PageHeader, btnCls, inputCls } from "./ui";
import { Icon } from "./Icon";
import { SubmitButton } from "./SubmitButton";

type Voucher = { amount: number; status: string };

/** The everyday money screen: who owes us (customers) or whom we owe (suppliers), with one button to collect or pay. */
export async function PartyDesk({ side, ok, error }: { side: "customers" | "suppliers"; ok: string; error: string }) {
  const ctx = await requirePerm("finance", "view");
  const { t, lang, money, date } = await getI18n();
  const supabase = await createClient();
  const sales = side === "customers";
  const direction = sales ? "sales" : "purchase";
  const today = todayIso();
  const [gl, { data: parties }, { data: balances }, { data: invoices, error: failed }] = await Promise.all([
    loadGl(supabase),
    supabase.from("parties").select("id, name, name_en, phone, kind").eq("is_active", true).order("name"),
    supabase.rpc("subledger_totals", { p_kind: "party", p_company: ctx.company?.id ?? null, p_from: null, p_to: "2100-12-31" }),
    supabase
      .from("invoices")
      .select("id, serial, reference, description, invoice_date, due_date, amount, party_id, journal_entries!inner(status), vouchers(amount, status)")
      .eq("direction", direction)
      .eq("status", "active")
      .eq("journal_entries.status", "posted")
      .order("invoice_date")
      .limit(2000),
  ]);
  const name = (p: { name: string; name_en: string | null } | undefined) => (p ? (lang === "en" ? p.name_en || p.name : p.name) : "—");
  const byId = new Map((parties ?? []).map((p) => [p.id, p]));
  const open = (invoices ?? [])
    .map((i) => ({ ...i, left: settlement(i.amount, (i.vouchers as unknown as Voucher[]).filter((v) => v.status === "issued")).left }))
    .filter((i) => i.left > 0);
  const net = new Map(((balances ?? []) as { holder_id: string; debit: number; credit: number }[]).map((b) => [b.holder_id, Number(b.debit) - Number(b.credit)]));
  const isCustomer = (k: string) => k === "customer" || k === "platform";
  const withInvoices = new Set((invoices ?? []).map((i) => i.party_id));
  const list = (parties ?? []).filter((p) => isCustomer(p.kind) === sales || withInvoices.has(p.id));
  const late = open.filter((i) => i.due_date && i.due_date < today);
  const canSettle = sales ? ctx.has("voucher.issue") : ctx.profile.role === "gm";
  const cash = gl.postable.filter((a) => a.is_cash);
  const act = sales ? t("حصّل") : t("ادفع");

  return (
    <div>
      <PageHeader
        module="finance"
        icon={sales ? "receivable" : "payable"}
        title={sales ? t("العملاء") : t("الموردون")}
        subtitle={sales ? t("اعمل الفاتورة، ولما الفلوس توصل اضغط «حصّل». القيد يتسجل لوحده") : t("سجّل الفاتورة، واضغط «ادفع». القيد يتسجل لوحده")}
        actions={ctx.can("finance", "create") && <ButtonLink href={`/finance/invoices/new?dir=${direction}`} icon="plus">{t("فاتورة جديدة")}</ButtonLink>}
      />
      <Flash ok={ok || undefined} error={error || (failed ? t("تعذّر تحميل الفواتير. حاول مرة أخرى.") : undefined)} />

      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Kpi module="finance" icon="wallet" label={sales ? t("لنا عند العملاء") : t("علينا للموردين")} value={money(open.reduce((s, i) => s + i.left, 0))} />
        <Kpi module="finance" icon="receipt" label={sales ? t("فواتير لم تُحصّل") : t("فواتير لم تُدفع")} value={open.length} />
        <Kpi module="finance" icon="clock" label={t("فواتير متأخرة")} value={late.length} negative={late.length > 0} />
      </div>

      <Card title={sales ? t("فواتير لم تُحصّل") : t("فواتير لم تُدفع")}>
        {open.length ? (
          <ul className="grid gap-3">
            {open.map((i) => (
              <li key={i.id} className="rounded-2xl border border-slate-200 p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <Link href={`/finance/invoices/${i.id}`} className="min-w-0 flex-1">
                    <span className="block truncate font-bold text-slate-900 hover:underline">{name(byId.get(i.party_id))}</span>
                    <span className="block truncate text-xs text-slate-500">
                      <bdi>{i.reference || i.serial}</bdi> · <bdi>{date(i.invoice_date)}</bdi>
                      {i.due_date && i.due_date < today && <span className="font-bold text-rose-700"> · {t("متأخرة")}</span>}
                    </span>
                  </Link>
                  <span className="num text-xl font-extrabold text-slate-900">{money(i.left)}</span>
                </div>
                {canSettle && (
                  <details className="mt-3">
                    <summary className={`${btnCls} h-11 w-full cursor-pointer list-none justify-center sm:w-auto [&::-webkit-details-marker]:hidden`}>
                      <Icon name="cash" className="h-4 w-4" /> {act}
                    </summary>
                    <form action={settleInvoice} className="mt-3 grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-3 md:grid-cols-4 md:items-end">
                      <input type="hidden" name="id" value={i.id} />
                      <input type="hidden" name="voucher_date" value={today} />
                      <Field label={t("المبلغ (د.ك)")}><input name="amount" required inputMode="decimal" defaultValue={i.left} className={`${inputCls} num font-semibold`} /></Field>
                      <Field label={sales ? t("إلى حساب") : t("من حساب")}>
                        <select name="cash_account_id" required className={inputCls}>{cash.map((a) => <option key={a.id} value={a.id}>{accLabel(a, lang)}</option>)}</select>
                      </Field>
                      <Field label={t("طريقة الدفع")}>
                        <select name="method" className={inputCls}>{Object.entries(PAY_METHODS).map(([k, l]) => <option key={k} value={k}>{t(l)}</option>)}</select>
                      </Field>
                      <SubmitButton className={`${btnCls} h-11 justify-center self-end`}>{sales ? t("تأكيد التحصيل") : t("تأكيد الدفع")}</SubmitButton>
                    </form>
                  </details>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">{sales ? t("لا توجد فواتير بانتظار التحصيل.") : t("لا توجد فواتير بانتظار الدفع.")}</p>
        )}
      </Card>

      <Card title={sales ? t("كل العملاء") : t("كل الموردين")}>
        <ul className="divide-y divide-slate-100">
          {list.map((p) => {
            const b = Math.round((net.get(p.id) ?? 0) * 1000) / 1000;
            return (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-3">
                <div className="min-w-0 flex-1">
                  <div className="truncate font-semibold text-slate-900">{name(p)}</div>
                  <div className="text-xs text-slate-500">{b === 0 ? t("الحساب صفر") : `${b > 0 ? t("لنا عنده") : t("له عندنا")} ${money(Math.abs(b))}`}</div>
                </div>
                {ctx.has("ledger.view") && <Link href={`/finance/ledgers/party/${p.id}`} className="rounded-lg px-2 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50">{t("كشف الحساب")}</Link>}
                {ctx.can("finance", "create") && <Link href={`/finance/invoices/new?dir=${direction}&party=${p.id}`} className="rounded-lg px-2 py-2 text-sm font-bold text-brand hover:bg-brand-50">＋ {t("فاتورة")}</Link>}
              </li>
            );
          })}
        </ul>
        {!list.length && <p className="p-4 text-center text-sm text-slate-500">{t("لا توجد بيانات بعد.")}</p>}
        {ctx.has("coa.manage") && (
          <form action={saveParty} className="mt-4 grid grid-cols-1 gap-3 border-t border-slate-100 pt-4 sm:grid-cols-3 sm:items-end">
            <input type="hidden" name="kind" value={sales ? "customer" : "supplier"} />
            <input type="hidden" name="company_id" value={ctx.company?.id ?? ""} />
            <input type="hidden" name="back" value={side} />
            <Field label={(sales ? t("اسم عميل جديد") : t("اسم مورد جديد")) + " *"}><input name="name" required className={inputCls} /></Field>
            <Field label={t("الهاتف")}><input name="phone" type="tel" dir="ltr" className={inputCls} /></Field>
            <SubmitButton className={`${btnCls} h-11 justify-center`}>{t("إضافة")}</SubmitButton>
          </form>
        )}
      </Card>
    </div>
  );
}
