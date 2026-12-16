import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { requirePerm } from "@/lib/auth";
import { getI18n } from "@/lib/i18n";
import { Card, Kpi, PageHeader } from "@/components/ui";
import { Icon } from "@/components/Icon";

/** One month's salaries for everyone: who is entered, who was paid, and which bank documents are missing. */
export default async function MonthlyPayrollPage({ searchParams }: PageProps<"/payroll">) {
  await requirePerm("hr", "view");
  const sp = await searchParams;
  const { t, money, date, locale, lang } = await getI18n();
  const now = new Date();
  const ym = typeof sp.month === "string" && /^\d{4}-\d{2}$/.test(sp.month) ? sp.month : `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  const supabase = await createClient();
  const [{ data: emps }, { data: rows, error }] = await Promise.all([
    supabase.from("employees").select("id, full_name_ar, full_name_en, employee_no, job_type, basic_salary, allowances, status").neq("status", "terminated").order("full_name_ar").limit(5000),
    supabase.from("salary_months").select("employee_id, net, deductions, paid_on, bank_doc_path, deduction_doc_path").eq("month", `${ym}-01`).limit(5000),
  ]);
  const byEmp = new Map((rows ?? []).map((r) => [r.employee_id, r]));
  const E = emps ?? [];
  const entered = E.filter((e) => byEmp.has(e.id));
  const totNet = entered.reduce((s, e) => s + Number(byEmp.get(e.id)!.net), 0);
  const paid = entered.filter((e) => byEmp.get(e.id)!.paid_on).length;
  const noBank = entered.filter((e) => !byEmp.get(e.id)!.bank_doc_path).length;
  const label = new Date(`${ym}-01T00:00:00`).toLocaleDateString(locale, { month: "long", year: "numeric" });
  const name = (e: { full_name_ar: string; full_name_en: string | null }) => (lang === "en" ? e.full_name_en || e.full_name_ar : e.full_name_ar);

  return (
    <div>
      <PageHeader module="hr" icon="wallet" title={`${t("الرواتب الشهرية")}: ${label}`} subtitle={t("راتب كل موظف في الشهر، مع مستند تحويل البنك ومستند الخصم")} />
      {error && <p className="mb-6 rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-800 ring-1 ring-amber-200">{t("هذه الصفحة تحتاج تحديث قاعدة البيانات 0008 أولاً.")}</p>}
      <form className="card mb-6 flex flex-wrap items-center gap-2 p-3 md:p-4 print:hidden">
        <input type="month" name="month" defaultValue={ym} className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm" />
        <button className="h-10 rounded-xl bg-ink px-4 text-sm font-semibold text-white">{t("عرض")}</button>
      </form>
      <div className="stagger mb-6 grid grid-cols-2 gap-4 xl:grid-cols-4">
        <Kpi module="hr" icon="employees" label={t("رواتب مُدخلة")} value={`${entered.length} ${t("من")} ${E.length}`} />
        <Kpi module="hr" icon="wallet" label={t("إجمالي الصافي")} value={money(totNet)} />
        <Kpi module="hr" icon="ok" label={t("تم تحويلها")} value={`${paid} ${t("من")} ${entered.length}`} />
        <Kpi module="hr" icon="attach" label={t("بدون مستند بنك")} value={noBank} negative={noBank > 0} />
      </div>
      <Card pad={false}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="text-[12px] text-slate-500">
              <tr>
                <th className="px-4 py-2.5 text-start font-medium">{t("الموظف")}</th>
                <th className="px-4 py-2.5 text-end font-medium">{t("الراتب الشهري (أساسي + بدلات)")}</th>
                <th className="px-4 py-2.5 text-end font-medium">{t("الصافي لهذا الشهر")}</th>
                <th className="px-4 py-2.5 text-start font-medium">{t("تاريخ التحويل")}</th>
                <th className="px-4 py-2.5 text-start font-medium">{t("المستندات")}</th>
                <th className="px-4 py-2.5" />
              </tr>
            </thead>
            <tbody>
              {E.map((e) => {
                const r = byEmp.get(e.id);
                return (
                  <tr key={e.id} className="border-t border-slate-100">
                    <td className="px-4 py-2.5">
                      <span className="font-semibold text-slate-800">{name(e)}</span>
                      {e.employee_no && <span className="ms-2 text-xs text-slate-400">{e.employee_no}</span>}
                    </td>
                    <td className="num px-4 py-2.5 text-end text-slate-600">{money(Number(e.basic_salary ?? 0) + Number(e.allowances ?? 0))}</td>
                    <td className="num px-4 py-2.5 text-end font-bold">{r ? money(Number(r.net)) : <span className="text-slate-300">—</span>}</td>
                    <td className="px-4 py-2.5">{r?.paid_on ? date(r.paid_on) : r ? <span className="text-amber-600">{t("لم يُحوَّل")}</span> : "—"}</td>
                    <td className="px-4 py-2.5 text-xs">
                      {r ? (
                        <span className="flex gap-1.5">
                          <span className={r.bank_doc_path ? "text-emerald-700" : "text-amber-600"}>{r.bank_doc_path ? "✓ " : "✗ "}{t("البنك")}</span>
                          {Number(r.deductions) > 0 && <span className={r.deduction_doc_path ? "text-emerald-700" : "text-amber-600"}>{r.deduction_doc_path ? "✓ " : "✗ "}{t("الخصم")}</span>}
                        </span>
                      ) : "—"}
                    </td>
                    <td className="px-4 py-2.5 text-end print:hidden">
                      <Link href={`/employees/${e.id}/payroll?edit=${ym}#salary`} className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-brand hover:bg-indigo-50">
                        <Icon name={r ? "post" : "plus"} className="h-3.5 w-3.5" /> {r ? t("فتح") : t("إدخال")}
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
