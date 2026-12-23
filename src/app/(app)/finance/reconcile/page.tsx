import { createClient } from "@/lib/supabase/server";
import { requirePerm } from "@/lib/auth";
import { getI18n } from "@/lib/i18n";
import { accLabel, lastMonths, loadGl, rpcAll, sp1, todayIso } from "@/lib/gl";
import { peopleNames } from "@/lib/people";
import { Card, Flash, PageHeader, btnDangerCls } from "@/components/ui";
import { ReconcileForm } from "@/components/ReconcileForm";
import { undoReconcile } from "./actions";

type Line = { line_id: string; entry_date: string; description: string; reference: string | null; debit: number; credit: number };

/** Match the books to a bank statement: tick what the bank shows until the difference is zero. */
export default async function ReconcilePage({ searchParams }: PageProps<"/finance/reconcile">) {
  const ctx = await requirePerm("finance", "view");
  const sp = await searchParams;
  const { t, lang, money, date, locale } = await getI18n();
  const supabase = await createClient();
  const gl = await loadGl(supabase);
  // bank accounts only: a cash box has no statement
  const banks = gl.postable.filter((a) => a.is_cash && a.code.startsWith("112"));
  const wanted = banks.find((a) => a.id === sp1(sp, "account"));
  const used = wanted
    ? null
    : (await supabase.from("journal_lines").select("account_id, journal_entries!inner(company_id)").eq("journal_entries.company_id", ctx.company?.id).in("account_id", banks.map((a) => a.id)).limit(1)).data;
  // with none chosen, open the bank this company has movements on
  const account = wanted ?? banks.find((a) => a.id === used?.[0]?.account_id) ?? banks[0];
  if (!account) return <PageHeader module="finance" icon="bank" title={t("التسوية البنكية")} subtitle={t("لا توجد بيانات بعد.")} />;
  const today = todayIso();
  const [lines, { data: past }] = await Promise.all([
    rpcAll<Line>(supabase, "bank_uncleared", { p_company: ctx.company?.id, p_account: account.id, p_to: today }, ["entry_date", "entry_no", "line_id"], 5000),
    supabase.from("bank_reconciliations").select("*").eq("company_id", ctx.company?.id).eq("account_id", account.id).order("statement_date", { ascending: false }).order("created_at", { ascending: false }).limit(24),
  ]);
  const names = await peopleNames(supabase, (past ?? []).map((p) => p.created_by));

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader
        module="finance" icon="bank" title={t("التسوية البنكية")}
        subtitle={t("ارفع كشف البنك، والسيستم يطابقه مع الحركات المسجلة")}
      />
      <Flash ok={sp.ok ? t("تم بنجاح") : undefined} error={sp1(sp, "error") || undefined} />
      <form className="card mb-6 flex flex-wrap items-center gap-2 p-3 print:hidden">
        <select name="account" defaultValue={account.id} aria-label={t("الحساب")} className="h-10 min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3 text-sm">
          {banks.map((a) => <option key={a.id} value={a.id}>{accLabel(a, lang)}</option>)}
        </select>
        <button className="h-10 rounded-xl bg-ink px-4 text-sm font-semibold text-white">{t("عرض")}</button>
      </form>
      {ctx.can("finance", "edit") && (
        <Card title={t("تسوية جديدة")} subtitle={accLabel(account, lang)}>
          <ReconcileForm
            key={account.id + (past?.length ?? 0)} account={account.id} today={today} last={past?.[0] ? { date: past[0].statement_date, balance: Number(past[0].statement_balance) } : null} lines={lines}
            months={lastMonths(12).reverse().map((m) => ({ value: m.to, label: new Date(`${m.from}T12:00:00`).toLocaleDateString(locale, { month: "long", year: "numeric" }) }))}
            L={{
              month: t("شهر الكشف"), date: t("تاريخ آخر الكشف"), opening: t("رصيد أول الكشف (د.ك)"), balance: t("رصيد آخر الكشف (د.ك)"),
              unlisted: t("حركات مسجلة هنا ومش في الكشف:"), jump: t("رصيد أول الكشف مش زي آخر تسوية. اتأكد إن الكشف بيبدأ من بعدها:"), note: t("ملاحظات"), pick: t("حركات لم تُطابق بعد"), all: t("تحديد الكل"), none: t("إلغاء التحديد"),
              empty: t("لا توجد حركات مرحّلة على الحساب ده حتى تاريخ الكشف."), matched: t("رصيد الحركات المحددة"), diff: t("الفرق"), save: t("حفظ التسوية"), saving: t("جارٍ الحفظ…"),
              load: t("ارفع كشف البنك (Excel أو CSV)"), loadHint: t("السيستم يعلّم على الحركات المتطابقة لوحده: نفس المبلغ، وفرق أسبوع بالكتير في التاريخ."),
              found: t("حركات اتطابقت من الكشف:"), missing: t("حركات في كشف البنك ومش مسجلة هنا. سجّلها، وبعدها ارفع الكشف تاني:"),
              addOut: t("سجّل مصروف"), addIn: t("سند قبض"), covered: t("الكشف ده كله داخل فترة اتعملها تسوية قبل كده."), unreadable: t("لم نتعرف على أعمدة الملف. لازم يكون Excel (xlsx) أو CSV وفيه التاريخ والمبلغ."),
            }}
          />
          <p className="mt-3 text-xs text-slate-500">{t("القيود المرحّلة بس هي اللي بتظهر هنا. القيد اللي لسه مستني اعتماد هيظهر بعد ترحيله.")}</p>
        </Card>
      )}
      <Card title={t("التسويات السابقة")}>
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
