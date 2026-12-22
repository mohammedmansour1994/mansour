import { createClient } from "@/lib/supabase/server";
import { requirePerm } from "@/lib/auth";
import { getI18n } from "@/lib/i18n";
import { accLabel, loadGl, rpcAll, sp1, todayIso } from "@/lib/gl";
import { peopleNames } from "@/lib/people";
import { ButtonLink, Card, Flash, PageHeader, btnDangerCls } from "@/components/ui";
import { ReconcileForm } from "@/components/ReconcileForm";
import { undoReconcile } from "../../erp-actions";

type Line = { line_id: string; entry_date: string; description: string; reference: string | null; debit: number; credit: number };

/** Match the books to a bank statement: tick what the bank shows until the difference is zero. */
export default async function ReconcilePage({ searchParams }: PageProps<"/finance/treasury/reconcile">) {
  const ctx = await requirePerm("finance", "view");
  const sp = await searchParams;
  const { t, lang, money, date } = await getI18n();
  const supabase = await createClient();
  const gl = await loadGl(supabase);
  const cash = gl.all.filter((a) => a.is_cash);
  const account = cash.find((a) => a.id === sp1(sp, "account")) ?? cash[0];
  if (!account) return <PageHeader module="finance" icon="bank" title={t("مطابقة كشف البنك")} subtitle={t("لا توجد بيانات بعد.")} />;
  const today = todayIso();
  const [lines, { data: before }, { data: past }] = await Promise.all([
    rpcAll<Line>(supabase, "bank_uncleared", { p_company: ctx.company?.id, p_account: account.id, p_to: today }, ["entry_date", "entry_no", "line_id"], 5000),
    supabase.rpc("bank_cleared_balance", { p_company: ctx.company?.id, p_account: account.id }),
    supabase.from("bank_reconciliations").select("*").eq("account_id", account.id).order("statement_date", { ascending: false }).order("created_at", { ascending: false }).limit(24),
  ]);
  const names = await peopleNames(supabase, (past ?? []).map((p) => p.created_by));

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader
        module="finance" icon="bank" title={t("مطابقة كشف البنك")}
        subtitle={accLabel(account, lang)}
        actions={<ButtonLink href="/finance/treasury" variant="secondary" icon="wallet">{t("الخزينة والبنوك")}</ButtonLink>}
      />
      <Flash ok={sp.ok ? t("تم بنجاح") : undefined} error={sp1(sp, "error") || undefined} />
      <form className="card mb-6 flex flex-wrap items-center gap-2 p-3 print:hidden">
        <select name="account" defaultValue={account.id} aria-label={t("الحساب")} className="h-10 min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3 text-sm">
          {cash.map((a) => <option key={a.id} value={a.id}>{accLabel(a, lang)}</option>)}
        </select>
        <button className="h-10 rounded-xl bg-ink px-4 text-sm font-semibold text-white">{t("عرض")}</button>
      </form>
      {ctx.can("finance", "edit") && (
        <Card title={t("مطابقة جديدة")} subtitle={t("اكتب رصيد كشف البنك، وعلّم على كل حركة ظاهرة فيه لحد ما الفرق يبقى صفر")}>
          <ReconcileForm
            key={account.id + (past?.length ?? 0)} account={account.id} today={today} before={Number(before ?? 0)} lines={lines}
            L={{
              date: t("تاريخ كشف البنك"), balance: t("رصيد كشف البنك (د.ك)"), note: t("ملاحظات"), pick: t("حركات لم تُطابق بعد"), all: t("تحديد الكل"), none: t("إلغاء التحديد"),
              empty: t("كل الحركات متطابقة."), matched: t("رصيد الحركات المحددة"), diff: t("الفرق"), save: t("حفظ المطابقة"), saving: t("جارٍ الحفظ…"),
              load: t("ارفع كشف البنك (Excel أو CSV)"), loadHint: t("السيستم يعلّم على الحركات المتطابقة لوحده: نفس المبلغ، وفرق أسبوع بالكتير في التاريخ."),
              found: t("حركات اتطابقت من الكشف:"), missing: t("حركات في كشف البنك ومش مسجلة هنا. سجّلها، وبعدها ارفع الكشف تاني:"),
              addOut: t("سجّل مصروف"), addIn: t("سند قبض"), unreadable: t("لم نتعرف على أعمدة الملف. لازم يكون Excel (xlsx) أو CSV وفيه التاريخ والمبلغ."),
            }}
          />
          <p className="mt-3 text-xs text-slate-500">{t("لو في الكشف رسوم بنكية مش مسجلة هنا، سجّلها كمصروف الأول وبعدها هتظهر في القائمة.")}</p>
        </Card>
      )}
      <Card title={t("المطابقات السابقة")}>
        <ul className="divide-y divide-slate-100 text-sm">
          {(past ?? []).map((p, i) => (
            <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <span>
                <b className="text-slate-900">{date(p.statement_date)}</b> <span className="text-slate-500">· {p.lines_count} {t("حركة")} · {names.get(p.created_by) ?? "—"}</span>
                {p.note && <span className="block text-xs text-slate-500">{p.note}</span>}
              </span>
              <span className="flex flex-wrap items-center gap-4">
                <span>{t("رصيد البنك")} <b className="num">{money(p.statement_balance)}</b></span>
                <span>{t("رصيد الدفاتر")} <b className="num">{money(p.book_balance)}</b></span>
                {i === 0 && ctx.can("finance", "edit") && (
                  <form action={undoReconcile}>
                    <input type="hidden" name="id" value={p.id} />
                    <input type="hidden" name="account" value={account.id} />
                    <button className={btnDangerCls}>{t("تراجع")}</button>
                  </form>
                )}
              </span>
            </li>
          ))}
          {!past?.length && <li className="py-6 text-center text-slate-500">{t("لا توجد بيانات بعد.")}</li>}
        </ul>
      </Card>
    </div>
  );
}
