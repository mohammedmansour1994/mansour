import Link from "next/link";
import { getI18n } from "@/lib/i18n";
import type { EmployeeStatement, Move, MoveType } from "@/lib/statement";
import { Badge, Kpi, type Tone } from "@/components/ui";

export const MOVE_TYPES: Record<MoveType, { label: string; plural: string; tone: Tone }> = {
  fine: { label: "مخالفة", plural: "المخالفات", tone: "red" },
  deduction: { label: "خصم", plural: "الخصومات", tone: "green" },
  talabat: { label: "طلبات", plural: "خصومات طلبات", tone: "violet" },
  cash: { label: "كاش", plural: "المبيعات النقدية", tone: "amber" },
  other: { label: "أخرى", plural: "أخرى", tone: "blue" },
};

/** What the person owes, in total and by source. */
export async function StatementTotals({ st }: { st: EmployeeStatement }) {
  const { t, money } = await getI18n();
  return (
    <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-5 [&>:first-child]:col-span-2 lg:[&>:first-child]:col-span-1">
      <Kpi module="hr" icon="wallet" label={st.balance < 0 ? t("له عند الشركة") : t("إجمالي المطلوب منه")} value={money(Math.abs(st.balance))} negative={st.balance > 0} />
      <Kpi module="hr" icon="fine" label={t("باقي المخالفات")} value={money(st.parts.fines)} negative={st.parts.fines > 0} />
      <Kpi module="hr" icon="request" label={t("خصومات طلبات")} value={money(st.parts.talabat)} negative={st.parts.talabat > 0} />
      <Kpi module="hr" icon="money" label={t("كاش معه لم يُسلَّم")} value={money(st.parts.cash)} negative={st.parts.cash > 0} />
      <Kpi module="hr" icon="journal" label={t("سلف وعهد ومستحقات")} value={money(st.parts.accounts)} negative={st.parts.accounts > 0} />
    </div>
  );
}

/** What the reader should know before relying on the numbers. */
export async function StatementNotes({ st, limited }: { st: EmployeeStatement; limited: boolean }) {
  const { t, money } = await getI18n();
  const box = "mb-4 rounded-2xl px-4 py-3 text-sm ring-1";
  return (
    <>
      {st.errors.length > 0 && <p className={`${box} bg-rose-50 text-rose-800 ring-rose-200`}>{t("تعذّر تحميل جزء من الحركات، فالرصيد غير مكتمل.")} {st.errors[0]}</p>}
      {st.handoversMissing && <p className={`${box} bg-amber-50 text-amber-800 ring-amber-200`}>{t("تسليم الكاش يحتاج تحديث قاعدة البيانات 0007 أولاً.")}</p>}
      {!st.moves.length && st.stickers > 0 && <p className={`${box} bg-sky-50 text-sky-800 ring-sky-200`}>{t("لا توجد عليه مخالفات أو خصومات. المسجل له ملصقات فقط:")} {money(st.stickers)}</p>}
      {limited && <p className={`${box} bg-slate-50 text-slate-600 ring-slate-200`}>{t("صلاحياتك لا تعرض كل الحركات، فقد يكون الرصيد الكامل مختلفاً.")}</p>}
    </>
  );
}

/** The movements, oldest first. The running balance is shown only when nothing is filtered or cut. */
export async function StatementTable({ moves, balance = true, totals = true, opening }: { moves: (Move & { balance: number })[]; balance?: boolean; totals?: boolean; opening?: number }) {
  const { t, locale, date } = await getI18n();
  const num = (n: number) => n.toLocaleString(locale, { maximumFractionDigits: 3 });
  const when = (m: Move) =>
    !m.date ? t("قبل المتابعة الشهرية") : m.monthOnly ? new Date(`${m.date}T00:00:00`).toLocaleDateString(locale, { month: "long", year: "numeric" }) : date(m.date);
  const sum = (k: "debit" | "credit") => num(moves.reduce((s, m) => s + m[k], 0));
  const cell = "num whitespace-nowrap px-2 py-2.5 text-end sm:px-4";

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-[13px] sm:text-sm">
        <thead className="border-b border-slate-200 bg-slate-50/80 text-xs text-slate-500">
          <tr>
            <th className="hidden px-4 py-3 text-start sm:table-cell">{t("التاريخ")}</th>
            <th className="px-3 py-3 text-start sm:px-4">{t("البيان")}</th>
            <th className="px-2 py-3 text-end sm:px-4">{t("عليه")}</th>
            <th className="px-2 py-3 text-end sm:px-4">{t("خُصم / سُدّد")}</th>
            {balance && <th className="px-2 py-3 text-end sm:px-4">{t("الرصيد")}</th>}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {opening != null && (
            <tr className="bg-slate-50/60 font-semibold">
              <td className="hidden sm:table-cell" />
              <td className="px-3 py-2.5 sm:px-4" colSpan={3}>{t("الرصيد الافتتاحي")}</td>
              <td className={cell}><bdi dir="ltr">{num(opening)}</bdi></td>
            </tr>
          )}
          {moves.map((m) => (
            <tr key={m.key} className="hover:bg-indigo-50/40">
              <td className="hidden whitespace-nowrap px-4 py-2.5 text-slate-600 sm:table-cell">{when(m)}</td>
              <td className="px-3 py-2.5 sm:px-4">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <Badge tone={MOVE_TYPES[m.type].tone}>{t(MOVE_TYPES[m.type].label)}</Badge>
                  {m.href ? <Link href={m.href} className="font-semibold text-brand hover:underline">{t(m.label)}</Link> : <span className="font-semibold text-slate-800">{t(m.label)}</span>}
                </div>
                <div className="mt-0.5 text-xs text-slate-500 sm:hidden">{when(m)}</div>
                {m.detail && <div className="mt-0.5 text-xs text-slate-500"><bdi>{t(m.detail)}</bdi></div>}
              </td>
              <td className={cell}>{m.debit ? num(m.debit) : ""}</td>
              <td className={`${cell} text-emerald-700`}>{m.credit ? num(m.credit) : ""}</td>
              {balance && <td className={`${cell} font-semibold`}><bdi dir="ltr">{num(m.balance)}</bdi></td>}
            </tr>
          ))}
          {!moves.length && (
            <tr><td colSpan={5} className="p-8 text-center text-slate-500">{t("لا توجد حركات مسجلة.")}</td></tr>
          )}
        </tbody>
        {totals && moves.length > 0 && (
          <tfoot className="border-t-2 border-slate-200 bg-slate-50/80 font-bold">
            <tr>
              <td className="hidden sm:table-cell" />
              <td className="px-3 py-3 sm:px-4">{t("الإجمالي")} ({t("د.ك")})</td>
              <td className={cell}>{sum("debit")}</td>
              <td className={cell}>{sum("credit")}</td>
              {balance && <td className={cell}><bdi dir="ltr">{num(moves[moves.length - 1].balance)}</bdi></td>}
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  );
}
