import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { requirePerm } from "@/lib/auth";
import { getI18n } from "@/lib/i18n";
import { todayIso } from "@/lib/gl";
import { partyAging, sumOf, type OpenInvoice } from "@/lib/invoices";
import { saveParty } from "@/app/(app)/finance/spend-actions";
import { ButtonLink, Card, Field, Flash, Kpi, PageHeader, btnCls, inputCls } from "./ui";
import { OpenInvoices } from "./OpenInvoices";
import { SubmitButton } from "./SubmitButton";

/** The everyday money screen: who owes us (customers) or whom we owe (suppliers), with one button to collect or pay. */
export async function PartyDesk({ side, ok, error }: { side: "customers" | "suppliers"; ok: string; error: string }) {
  const ctx = await requirePerm("finance", "view");
  const { t, lang, money } = await getI18n();
  const supabase = await createClient();
  const sales = side === "customers";
  const direction = sales ? "sales" : "purchase";
  const today = todayIso();
  const [{ data: parties }, aging, { data: openRows, error: failed }] = await Promise.all([
    supabase.from("parties").select("id, name, name_en, phone, kind, credit_limit").eq("is_active", true).order("name"),
    partyAging(supabase, ctx.company?.id, direction, today),
    supabase.rpc("invoice_open", { p_company: ctx.company?.id, p_direction: direction }).limit(100),
  ]);
  const name = (p: { name: string; name_en: string | null } | undefined) => (p ? (lang === "en" ? p.name_en || p.name : p.name) : "—");
  const byId = new Map((parties ?? []).map((p) => [p.id, p]));
  const age = new Map(aging.map((a) => [a.party_id, a]));
  const open = (openRows ?? []) as OpenInvoice[];
  const openCount = sumOf(aging, "open_count");
  const late = sumOf(aging, "late_count");
  const isCustomer = (k: string) => k === "customer" || k === "platform";
  const list = (parties ?? []).filter((p) => isCustomer(p.kind) === sales || age.has(p.id));

  return (
    <div>
      <PageHeader
        module="finance"
        icon={sales ? "receivable" : "payable"}
        title={sales ? t("العملاء") : t("الموردون")}
        subtitle={sales ? t("اعمل الفاتورة وابعتها، ولما الفلوس توصل اضغط «حصّل» وأرفق صورة التحويل. القيد يتسجل لوحده") : t("سجّل الفاتورة، ولما تدفع اضغط «ادفع» وأرفق صورة التحويل. القيد يتسجل لوحده")}
        actions={ctx.can("finance", "create") && <ButtonLink href={`/finance/invoices/new?dir=${direction}`} icon="plus">{t("فاتورة جديدة")}</ButtonLink>}
      />
      <Flash ok={ok || undefined} error={error || (failed ? t("تعذّر تحميل الفواتير. حاول مرة أخرى.") : undefined)} />

      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Kpi module="finance" icon="wallet" label={sales ? t("لنا عند العملاء") : t("علينا للموردين")} value={money(sumOf(aging, "ledger"))} href={`/finance/reports/aging?dir=${direction}`} />
        <Kpi module="finance" icon="receipt" label={sales ? t("فواتير لم تُحصّل") : t("فواتير لم تُدفع")} value={openCount} />
        <Kpi module="finance" icon="clock" label={t("فواتير متأخرة")} value={late} negative={late > 0} />
      </div>

      <Card title={sales ? t("فواتير لم تُحصّل") : t("فواتير لم تُدفع")} subtitle={openCount > open.length ? `${t("أقدم الفواتير أولاً، والباقي في ملف كل طرف")} (${open.length}/${openCount})` : undefined}>
        <OpenInvoices rows={open} sales={sales} names={new Map(open.map((i) => [i.party_id, name(byId.get(i.party_id))]))} />
      </Card>

      <Card title={sales ? t("كل العملاء") : t("كل الموردين")}>
        <ul className="divide-y divide-slate-100">
          {list.map((p) => {
            const a = age.get(p.id);
            const b = Number(a?.ledger ?? 0);
            const over = sales && p.credit_limit != null && b > Number(p.credit_limit);
            return (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-3">
                <Link href={`/finance/parties/${p.id}`} className="min-w-0 flex-1">
                  <span className="block truncate font-semibold text-slate-900 hover:underline">{name(p)}</span>
                  <span className="block text-xs text-slate-500">
                    {b === 0 ? t("الحساب صفر") : `${b > 0 === sales ? t("لنا عنده") : t("له عندنا")} ${money(Math.abs(b))}`}
                    {over && <b className="text-rose-700"> · {t("تعدى حد الائتمان")}</b>}
                  </span>
                </Link>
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
