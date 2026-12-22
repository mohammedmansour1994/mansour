import Link from "next/link";
import { RecordElsewhere } from "@/components/RecordElsewhere";
import { createClient } from "@/lib/supabase/server";
import { requirePerm } from "@/lib/auth";
import { getI18n } from "@/lib/i18n";
import { signedUrls } from "@/lib/storage";
import { endOfService, leaveBalance, LEAVE_TYPES, serviceSpan, type EosReason } from "@/lib/hr";
import { Card, Flash, Kpi, PageHeader, btnCls, btnSecondaryCls, inputCls } from "@/components/ui";
import { Icon } from "@/components/Icon";
import { SubmitButton } from "@/components/SubmitButton";
import { addLeave, deleteLeave, deleteSalaryMonth, saveSalaryMonth, setOpeningLeave } from "./actions";

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const lbl = "mb-1.5 block text-[13px] font-medium text-slate-600";

/** Salary of every month with its documents, end-of-service estimate and leave balance for one employee. */
export default async function PayrollPage({ params, searchParams }: PageProps<"/employees/[id]/payroll">) {
  const ctx = await requirePerm("hr", "view");
  const { id } = await params;
  const sp = await searchParams;
  const { t, money, date, locale } = await getI18n();
  const supabase = await createClient();

  const { data: emp } = await supabase
    .from("employees")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (!emp) return <RecordElsewhere table="employees" id={id} back={`/employees/${id}/payroll`} />;

  const [{ data: months, error: mErr }, { data: leaves }] = await Promise.all([
    supabase.from("salary_months").select("*").eq("employee_id", id).order("month", { ascending: false }).limit(240),
    supabase.from("leaves").select("*").eq("employee_id", id).order("start_date", { ascending: false }).limit(500),
  ]);
  const ready = !mErr;
  const M = months ?? [];
  const L = leaves ?? [];
  const urls = await signedUrls(supabase, [...M.flatMap((m) => [m.bank_doc_path, m.deduction_doc_path]), ...L.map((l) => l.doc_path)].filter(Boolean) as string[]);

  const today = iso(new Date());
  const endDate = typeof sp.end === "string" && /^\d{4}-\d{2}-\d{2}$/.test(sp.end) ? sp.end : today;
  const reason: EosReason = sp.reason === "resignation" ? "resignation" : "termination";
  const monthly = Number(emp.basic_salary ?? 0) + Number(emp.allowances ?? 0);
  const eos = emp.hire_date ? endOfService(monthly, emp.hire_date, endDate, reason) : null;
  const span = emp.hire_date ? serviceSpan(emp.hire_date, endDate) : null;
  const annualTaken = L.filter((l) => l.leave_type === "annual").reduce((s, l) => s + Number(l.days), 0);
  const leave = leaveBalance(emp.hire_date, today, Number(emp.leave_opening_days ?? 0), annualTaken);

  const thisMonth = today.slice(0, 7);
  const editYm = typeof sp.edit === "string" && /^\d{4}-\d{2}$/.test(sp.edit) ? sp.edit : thisMonth;
  const editRow = M.find((m) => m.month.slice(0, 7) === editYm);
  const base = `/employees/${id}/payroll`;
  const canAdd = ctx.can("hr", "create");
  const canEdit = ctx.can("hr", "edit");
  const canDel = ctx.can("hr", "delete");
  const ymLabel = (m: string) => new Date(m + "T00:00:00").toLocaleDateString(locale, { month: "long", year: "numeric" });
  const docLink = (path: string | null, name: string | null, label: string) => {
    const u = path ? urls.get(path) : null;
    return u ? (
      <a href={u} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 px-2 py-0.5 text-xs font-semibold text-brand ring-1 ring-indigo-100 hover:underline" title={name ?? ""}>
        <Icon name="attach" className="h-3.5 w-3.5" /> {label}
      </a>
    ) : null;
  };
  const totNet = M.reduce((s, m) => s + Number(m.net), 0);

  return (
    <div>
      <PageHeader
        module="hr"
        icon="wallet"
        title={`${t("الرواتب والإجازات ونهاية الخدمة")}: ${emp.full_name_ar}`}
        subtitle={t("راتب كل شهر مع مستند البنك ومستند الخصم، ورصيد الإجازات، ومكافأة نهاية الخدمة")}
        actions={
          <>
            <Link href={`/employees/${id}`} className={btnSecondaryCls}><Icon name="employees" className="h-4 w-4" /> {t("البيانات الشخصية")}</Link>
            <Link href={`/employees/${id}/file`} className={btnSecondaryCls}><Icon name="documents" className="h-4 w-4" /> {t("ملف السائق الكامل")}</Link>
          </>
        }
      />
      <Flash
        ok={sp.ok === "salary" ? t("تم حفظ راتب الشهر.") : sp.ok === "leave" ? t("تم حفظ الإجازة.") : sp.ok === "deleted" ? t("تم الحذف.") : undefined}
        error={typeof sp.error === "string" ? t(sp.error) : undefined}
      />
      {!ready && <p className="mb-6 rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-800 ring-1 ring-amber-200">{t("هذه الصفحة تحتاج تحديث قاعدة البيانات 0008 أولاً.")}</p>}

      <div className="stagger mb-6 grid grid-cols-2 gap-4 xl:grid-cols-4">
        <Kpi module="hr" icon="money" label={t("الراتب الشهري (أساسي + بدلات)")} value={money(monthly)} />
        <Kpi module="hr" icon="clock" label={t("مدة الخدمة")} value={span ? `${span.y} ${t("سنة")} ${span.m} ${t("شهر")}` : "—"} />
        <Kpi module="hr" icon="wallet" label={t("مكافأة نهاية الخدمة (تقديرية)")} value={eos ? money(eos.amount) : "—"} />
        <Kpi module="hr" icon="periods" label={t("رصيد الإجازات السنوية")} value={`${leave.balance} ${t("يوم")}`} negative={leave.balance < 0} />
      </div>

      {/* ---------------- salary months ---------------- */}
      <Card title={t("رواتب الأشهر")} subtitle={`${M.length} ${t("شهر")} · ${t("إجمالي المصروف")} ${money(totNet)}`} className="scroll-mt-24" pad={false}>
        <div id="salary" />
        {ready && canAdd && (
          <form action={saveSalaryMonth} className="mx-5 mb-5 grid gap-3 rounded-2xl bg-slate-50 p-4 ring-1 ring-slate-200 sm:grid-cols-2 lg:grid-cols-4 md:mx-6 print:hidden">
            <input type="hidden" name="employee_id" value={id} />
            <input type="hidden" name="back" value={base} />
            <label className="block">
              <span className={lbl}>{t("الشهر")} *</span>
              <input type="month" name="month" required defaultValue={editYm} className={inputCls} />
            </label>
            <label className="block"><span className={lbl}>{t("الراتب الأساسي")}</span><input name="basic" inputMode="decimal" defaultValue={String(editRow?.basic ?? emp.basic_salary ?? "")} className={`${inputCls} num`} /></label>
            <label className="block"><span className={lbl}>{t("البدلات")}</span><input name="allowances" inputMode="decimal" defaultValue={String(editRow?.allowances ?? emp.allowances ?? "")} className={`${inputCls} num`} /></label>
            <label className="block"><span className={lbl}>{t("العمولة")}</span><input name="commission" inputMode="decimal" defaultValue={String(editRow?.commission ?? "")} className={`${inputCls} num`} /></label>
            <label className="block"><span className={lbl}>{t("إضافي")}</span><input name="overtime" inputMode="decimal" defaultValue={String(editRow?.overtime ?? "")} className={`${inputCls} num`} /></label>
            <label className="block"><span className={lbl}>{t("الخصومات")}</span><input name="deductions" inputMode="decimal" defaultValue={String(editRow?.deductions ?? "")} className={`${inputCls} num`} /></label>
            <label className="block"><span className={lbl}>{t("سبب الخصم")}</span><input name="deduction_reason" defaultValue={editRow?.deduction_reason ?? ""} className={inputCls} /></label>
            <label className="block"><span className={lbl}>{t("تاريخ التحويل")}</span><input type="date" name="paid_on" defaultValue={editRow?.paid_on ?? ""} className={inputCls} /></label>
            <label className="block sm:col-span-2">
              <span className={lbl}>{t("مستند تحويل الراتب من البنك")}</span>
              <input type="file" name="bank_doc" accept="image/*,application/pdf" className="block w-full rounded-xl border border-dashed border-slate-300 bg-white px-3 py-2 text-sm file:me-3 file:rounded-lg file:border-0 file:bg-fuchsia-600 file:px-3 file:py-1.5 file:text-white" />
            </label>
            <label className="block sm:col-span-2">
              <span className={lbl}>{t("مستند الخصم")}</span>
              <input type="file" name="deduction_doc" accept="image/*,application/pdf" className="block w-full rounded-xl border border-dashed border-slate-300 bg-white px-3 py-2 text-sm file:me-3 file:rounded-lg file:border-0 file:bg-rose-600 file:px-3 file:py-1.5 file:text-white" />
            </label>
            <label className="block sm:col-span-2 lg:col-span-3"><span className={lbl}>{t("ملاحظات")}</span><input name="notes" defaultValue={editRow?.notes ?? ""} className={inputCls} /></label>
            <div className="flex items-end">
              <SubmitButton className={`${btnCls} w-full justify-center`}>{editRow ? t("تحديث راتب الشهر") : t("حفظ راتب الشهر")}</SubmitButton>
            </div>
            {editRow && <p className="text-xs text-slate-500 sm:col-span-2 lg:col-span-4">{t("هذا الشهر محفوظ من قبل، والحفظ يحدّثه. رفع مستند جديد يستبدل القديم.")}</p>}
          </form>
        )}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] text-sm">
            <thead className="text-[12px] text-slate-500">
              <tr>
                {[t("الشهر"), t("الأساسي"), t("البدلات"), t("العمولة"), t("إضافي"), t("الخصومات"), t("الصافي"), t("تاريخ التحويل"), t("المستندات"), ""].map((h, i) => (
                  <th key={i} className={`px-4 py-2.5 font-medium ${i > 0 && i < 7 ? "text-end" : "text-start"}`}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {M.length === 0 && (
                <tr><td colSpan={10} className="px-4 py-10 text-center text-slate-400">{t("لا توجد رواتب مسجلة بعد.")}</td></tr>
              )}
              {M.map((m) => (
                <tr key={m.id} className="border-t border-slate-100 align-top">
                  <td className="px-4 py-2.5 font-semibold text-slate-800">{ymLabel(m.month)}</td>
                  <td className="num px-4 py-2.5 text-end">{money(Number(m.basic))}</td>
                  <td className="num px-4 py-2.5 text-end">{money(Number(m.allowances))}</td>
                  <td className="num px-4 py-2.5 text-end">{money(Number(m.commission))}</td>
                  <td className="num px-4 py-2.5 text-end">{money(Number(m.overtime))}</td>
                  <td className="num px-4 py-2.5 text-end text-coral">
                    {Number(m.deductions) ? money(Number(m.deductions)) : "—"}
                    {m.deduction_reason && <div className="text-[11px] text-slate-500">{m.deduction_reason}</div>}
                  </td>
                  <td className="num px-4 py-2.5 text-end font-extrabold text-slate-900">{money(Number(m.net))}</td>
                  <td className="px-4 py-2.5 text-slate-600">{m.paid_on ? date(m.paid_on) : <span className="text-amber-600">{t("لم يُحوَّل")}</span>}</td>
                  <td className="px-4 py-2.5">
                    <div className="flex flex-wrap gap-1.5">
                      {docLink(m.bank_doc_path, m.bank_doc_name, t("البنك"))}
                      {docLink(m.deduction_doc_path, m.deduction_doc_name, t("الخصم"))}
                      {!m.bank_doc_path && <span className="text-xs text-amber-600">{t("بدون مستند بنك")}</span>}
                    </div>
                  </td>
                  <td className="px-4 py-2.5 print:hidden">
                    <div className="flex gap-1">
                      {canEdit && <Link href={`${base}?edit=${m.month.slice(0, 7)}#salary`} className="rounded-lg px-2 py-1 text-xs font-semibold text-brand hover:bg-indigo-50">{t("تعديل")}</Link>}
                      {canDel && (
                        <form action={deleteSalaryMonth}>
                          <input type="hidden" name="id" value={m.id} />
                          <input type="hidden" name="employee_id" value={id} />
                          <input type="hidden" name="back" value={base} />
                          <button className="rounded-lg px-2 py-1 text-xs font-semibold text-rose-600 hover:bg-rose-50">{t("حذف")}</button>
                        </form>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <div className="grid gap-6 xl:grid-cols-2">
        {/* ---------------- end of service ---------------- */}
        <Card title={t("مكافأة نهاية الخدمة")} subtitle={t("حسب قانون العمل الكويتي في القطاع الأهلي (6/2010) — تقدير")}>
          {!emp.hire_date ? (
            <p className="text-sm text-amber-700">{t("أضف تاريخ التعيين في بيانات الموظف ليتم الحساب.")}</p>
          ) : (
            <>
              <form className="mb-4 grid gap-3 sm:grid-cols-3 print:hidden">
                <label className="block"><span className={lbl}>{t("تاريخ نهاية الخدمة")}</span><input type="date" name="end" defaultValue={endDate} className={inputCls} /></label>
                <label className="block">
                  <span className={lbl}>{t("سبب انتهاء الخدمة")}</span>
                  <select name="reason" defaultValue={reason} className={inputCls}>
                    <option value="termination">{t("إنهاء من صاحب العمل / انتهاء العقد")}</option>
                    <option value="resignation">{t("استقالة")}</option>
                  </select>
                </label>
                <div className="flex items-end"><button className={`${btnSecondaryCls} w-full justify-center`}>{t("احسب")}</button></div>
              </form>
              <dl className="space-y-2 text-sm">
                {([
                  [t("تاريخ التعيين"), date(emp.hire_date)],
                  [t("مدة الخدمة"), `${span!.y} ${t("سنة")} ${span!.m} ${t("شهر")} (${eos!.years.toFixed(2)} ${t("سنة")})`],
                  [t("الراتب المعتمد (أساسي + بدلات)"), money(monthly)],
                  [t("أجر اليوم (الراتب ÷ 26)"), money(eos!.daily)],
                  [t("أول 5 سنوات: 15 يوماً عن كل سنة"), money(eos!.first)],
                  [t("بعد 5 سنوات: شهر عن كل سنة"), money(eos!.after)],
                  [t("المكافأة الكاملة"), `${money(eos!.full)}${eos!.capped ? ` (${t("الحد الأقصى سنة ونصف راتب")})` : ""}`],
                  ...(reason === "resignation" ? [[t("نسبة الاستقالة"), eos!.factor === 0 ? t("لا شيء (أقل من 3 سنوات)") : eos!.factor === 0.5 ? t("النصف (3 إلى 5 سنوات)") : eos!.factor < 1 ? t("الثلثان (5 إلى 10 سنوات)") : t("كاملة (10 سنوات فأكثر)")] as [string, string]] : []),
                ] as [string, string][]).map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-3 border-b border-dashed border-slate-100 pb-2">
                    <dt className="text-slate-500">{k}</dt>
                    <dd className="num text-end font-semibold text-slate-800">{v}</dd>
                  </div>
                ))}
                <div className="flex items-center justify-between gap-3 rounded-2xl bg-gradient-to-l from-fuchsia-600 to-violet-700 px-4 py-3 text-white">
                  <dt className="font-semibold">{t("المستحق")}</dt>
                  <dd className="num text-2xl font-extrabold">{money(eos!.amount)}</dd>
                </div>
              </dl>
              <p className="mt-3 text-xs text-slate-500">{t("تقدير للمساعدة فقط. يضاف إليه رصيد الإجازات غير المستخدمة، ويُراجع مع المستشار القانوني قبل الصرف.")}</p>
            </>
          )}
        </Card>

        {/* ---------------- leave ---------------- */}
        <Card title={t("الإجازات")} subtitle={t("30 يوماً في السنة (2.5 يوم عن كل شهر)، تُستحق بعد 9 أشهر من الخدمة")}>
          <div id="leave" className="scroll-mt-24" />
          <div className="mb-4 grid grid-cols-2 gap-3 text-center sm:grid-cols-4">
            {[
              [t("رصيد سابق"), Number(emp.leave_opening_days ?? 0)],
              [t("المستحق"), leave.accrued],
              [t("المأخوذ (سنوية)"), annualTaken],
              [t("الرصيد"), leave.balance],
            ].map(([k, v], i) => (
              <div key={i} className={`rounded-2xl p-3 ${i === 3 ? "bg-fuchsia-600 text-white" : "bg-slate-50 text-slate-800 ring-1 ring-slate-200"}`}>
                <div className="num text-xl font-extrabold">{v}</div>
                <div className={`text-[11.5px] ${i === 3 ? "text-fuchsia-100" : "text-slate-500"}`}>{k}</div>
              </div>
            ))}
          </div>
          {!leave.eligible && emp.hire_date && <p className="mb-3 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-800">{t("لم يكمل 9 أشهر بعد، فالإجازة السنوية لم تُستحق للاستخدام.")}</p>}

          {ready && canAdd && (
            <form action={addLeave} className="mb-4 grid gap-3 rounded-2xl bg-slate-50 p-4 ring-1 ring-slate-200 sm:grid-cols-2 print:hidden">
              <input type="hidden" name="employee_id" value={id} />
              <input type="hidden" name="back" value={base} />
              <label className="block">
                <span className={lbl}>{t("نوع الإجازة")}</span>
                <select name="leave_type" className={inputCls} defaultValue="annual">
                  {Object.entries(LEAVE_TYPES).map(([k, v]) => <option key={k} value={k}>{t(v)}</option>)}
                </select>
              </label>
              <label className="block"><span className={lbl}>{t("عدد الأيام (اتركه فارغاً للحساب)")}</span><input name="days" inputMode="decimal" className={`${inputCls} num`} /></label>
              <label className="block"><span className={lbl}>{t("من")} *</span><input type="date" name="start_date" required className={inputCls} /></label>
              <label className="block"><span className={lbl}>{t("إلى")}</span><input type="date" name="end_date" className={inputCls} /></label>
              <label className="block"><span className={lbl}>{t("مستند (تقرير طبي / طلب إجازة)")}</span><input type="file" name="doc" accept="image/*,application/pdf" className="block w-full text-sm" /></label>
              <label className="block"><span className={lbl}>{t("ملاحظات")}</span><input name="notes" className={inputCls} /></label>
              <SubmitButton className={`${btnCls} justify-center sm:col-span-2`}>{t("تسجيل الإجازة")}</SubmitButton>
            </form>
          )}

          <ul className="space-y-2">
            {L.length === 0 && <li className="py-4 text-center text-sm text-slate-400">{t("لا توجد إجازات مسجلة.")}</li>}
            {L.map((l) => (
              <li key={l.id} className="flex items-center gap-3 rounded-xl bg-white p-3 text-sm ring-1 ring-slate-200">
                <span className={`rounded-full px-2 py-0.5 text-[11.5px] font-semibold ring-1 ${l.leave_type === "annual" ? "bg-fuchsia-50 text-fuchsia-700 ring-fuchsia-200" : "bg-slate-100 text-slate-600 ring-slate-200"}`}>{t(LEAVE_TYPES[l.leave_type] ?? l.leave_type)}</span>
                <span className="text-slate-700">{date(l.start_date)} → {date(l.end_date)}</span>
                <span className="num font-bold text-slate-900">{Number(l.days)} {t("يوم")}</span>
                {docLink(l.doc_path, l.doc_name, t("مستند"))}
                {canDel && (
                  <form action={deleteLeave} className="ms-auto print:hidden">
                    <input type="hidden" name="id" value={l.id} />
                    <input type="hidden" name="employee_id" value={id} />
                    <input type="hidden" name="back" value={base} />
                    <button className="rounded-lg px-2 py-1 text-xs font-semibold text-rose-600 hover:bg-rose-50">{t("حذف")}</button>
                  </form>
                )}
              </li>
            ))}
          </ul>

          {ready && canEdit && (
            <form action={setOpeningLeave} className="mt-4 flex flex-wrap items-end gap-2 border-t border-slate-100 pt-4 print:hidden">
              <input type="hidden" name="employee_id" value={id} />
              <input type="hidden" name="back" value={base} />
              <label className="block">
                <span className={lbl}>{t("رصيد إجازات سابق قبل النظام (أيام)")}</span>
                <input name="leave_opening_days" inputMode="decimal" defaultValue={String(emp.leave_opening_days ?? 0)} className={`${inputCls} num w-40`} />
              </label>
              <SubmitButton className={btnSecondaryCls}>{t("حفظ")}</SubmitButton>
            </form>
          )}
        </Card>
      </div>
    </div>
  );
}
