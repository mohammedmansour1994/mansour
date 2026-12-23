import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { requirePerm } from "@/lib/auth";
import { getI18n } from "@/lib/i18n";
import { ButtonLink, Card, Flash, Kpi, PageHeader } from "@/components/ui";
import { Icon } from "@/components/Icon";
import { DataTable, type Column } from "@/components/DataTable";
import { MONTH_PAY_COLS, payOf, POLICY_COLS, POLICY_METHOD_LABELS, POLICY_VEHICLE_LABELS, type MonthPay, type PayPolicy } from "@/lib/pay-policy";
import { deletePolicy } from "./actions";
import { PolicyForm } from "./PolicyForm";

/** Words the form shows; it runs in the browser, so they are translated here and passed in. */
const FORM_WORDS = [
  "العقد والمركبة وأسعار الجهة", "العقد المسجل في بيانات السائقين", "كل العقود", "نوع المركبة لهذه السياسة", "السيارة", "الدراجة", "المركبة المختارة",
  "قيمة الطلب العادي", "قيمة طلب الستاك / الدبل أوردر", "د.ك / طلب", "د.ك / شهر", "أسعار الجهة هي ما تدفعه المنصة للشركة عن الطلب، وليست راتب السائق.",
  "طريقة حساب راتب السائق", "سعر لكل طلب", "تارجت بالشرائح", "قيمة الفاتورة بعد خصم رسوم الشركة", "للسائق عن الطلب العادي", "للسائق عن طلب الستاك",
  "رسوم الشركة", "إيجار المركبة", "رسوم عن كل طلب", "طلب الستاك يُحسب كم طلب؟", "من عدد طلبات", "مبلغ ثابت (د.ك)", "لكل طلب محسوب (د.ك)", "إضافة شريحة", "حذف آخر شريحة",
  "خصم الإقامة", "خصم السكن (لمن يسكن في سكن الشركة)", "مثال على الراتب", "إجمالي الطلبات", "منها طلبات ستاك", "يسكن في سكن الشركة", "قيمة الفاتورة (تقديرية)", "أجر الطلبات",
  "رسوم الشركة والإيجار", "الحد الأدنى للطلبات في الشهر (اختياري)", "طلب", "خصم كل طلب ناقص عن الحد الأدنى", "خصم النقص عن الحد الأدنى", "الإقامة والسكن", "الراتب المحسوب", "راجع عدد الطلبات: طلبات الستاك جزء من إجمالي الطلبات", "اسم السياسة", "يُكتب تلقائياً إذا تركته فارغاً", "ملاحظات", "حفظ التعديل", "حفظ السياسة",
];

/** How drivers' salaries are worked out: create a policy, see the saved ones, and review the salaries calculated from them. */
export default async function PayrollPolicyPage({ searchParams }: PageProps<"/payroll/policy">) {
  const ctx = await requirePerm("hr", "view");
  const sp = await searchParams;
  const { t, lang, money, locale } = await getI18n();
  const supabase = await createClient();
  const [{ data: pol, error }, { data: emps }, { data: pays }] = await Promise.all([
    supabase.from("payroll_policies").select(POLICY_COLS).order("name").limit(500),
    supabase.from("employees").select("*").limit(5000),
    supabase.from("driver_month_pay").select(MONTH_PAY_COLS).order("month", { ascending: false }).limit(5000),
  ]);
  const policies = (pol ?? []) as PayPolicy[];
  const people = new Map((emps ?? []).map((e) => [e.id as string, e]));
  const months = [...new Set(((pays ?? []) as MonthPay[]).map((r) => r.month.slice(0, 7)))];
  const canCreate = ctx.can("hr", "create");
  const editing = typeof sp.edit === "string" ? policies.find((p) => p.id === sp.edit) : undefined;
  const asked = typeof sp.tab === "string" ? sp.tab : null;
  const tab = editing ? "new" : asked === "new" && canCreate ? "new" : asked === "salaries" ? "salaries" : asked === "saved" || policies.length || !canCreate ? "saved" : "new";
  const used = new Map<string, number>();
  for (const e of emps ?? []) if (e.pay_policy_id) used.set(e.pay_policy_id, (used.get(e.pay_policy_id) ?? 0) + 1);
  const name = (e?: { full_name_ar: string; full_name_en: string | null }) => (e ? (lang === "en" ? e.full_name_en || e.full_name_ar : e.full_name_ar) : "—");

  const ym = typeof sp.month === "string" && months.includes(sp.month) ? sp.month : months[0];
  const byId = new Map(policies.map((p) => [p.id, p]));
  const rows = ((pays ?? []) as MonthPay[])
    .filter((r) => r.month.slice(0, 7) === ym)
    .map((r) => {
      const p = r.policy_id ? byId.get(r.policy_id) : undefined;
      const c = payOf(p, r);
      const file = r.file_income === null ? null : Number(r.file_income);
      return {
        id: r.employee_id, name: name(people.get(r.employee_id)), policy: p?.name ?? r.method_label, orders: r.orders, stacked: r.stacked_orders,
        gross: c?.gross, charges: c ? c.charges + c.deductions : null, net: c?.net, file, diff: c && file !== null ? Math.round((c.net - file) * 1000) / 1000 : null,
      };
    })
    .sort((a, b) => (b.net ?? -1e9) - (a.net ?? -1e9));
  const done = rows.filter((r) => r.net != null);
  const both = done.filter((r) => r.file !== null);
  const columns: Column[] = [
    { key: "name", label: t("السائق"), href: "/employees/{id}#policy", bold: true },
    { key: "policy", label: t("السياسة") },
    { key: "orders", label: t("الطلبات"), type: "number" },
    { key: "stacked", label: t("منها ستاك"), type: "number" },
    { key: "gross", label: t("قبل الخصم"), type: "money" },
    { key: "charges", label: t("الرسوم والإقامة والسكن"), type: "money" },
    { key: "net", label: t("الراتب المحسوب"), type: "money", bold: true },
    { key: "file", label: t("دخل السائق في الملف"), type: "money" },
    { key: "diff", label: t("الفرق"), type: "money" },
  ];
  const monthName = (m: string) => new Date(`${m}-01T00:00:00`).toLocaleDateString(locale, { month: "long", year: "numeric" });

  /** A policy's rule in one or two short lines. */
  const rule = (p: PayPolicy): string[] =>
    p.method === "per_order"
      ? [`${t("الطلب العادي")}: ${money(p.order_rate)}`, `${t("طلب الستاك")}: ${money(p.stacked_rate)}`, ...p.tiers.map((x) => `${t("خصم كل طلب ناقص عن")} ${x.from}: ${money(x.rate)}`)]
      : p.method === "target"
        ? p.tiers.map((x) => `${t("من")} ${x.from} ${t("طلب")}: ${x.fixed ? `${money(x.fixed)} + ` : ""}${money(x.rate)} ${t("لكل طلب")}`)
        : [
            ...(Number(p.company_charge) ? [`${t("رسوم الشركة")}: ${money(p.company_charge)}`] : []),
            ...(Number(p.vehicle_rent) ? [`${t("إيجار المركبة")}: ${money(p.vehicle_rent)}`] : []),
            ...(Number(p.per_order_charge) ? [`${t("رسوم عن كل طلب")}: ${money(p.per_order_charge)}`] : []),
          ];

  const tabs = [
    ...(canCreate ? [{ key: "new", label: editing ? t("تعديل سياسة") : t("إنشاء سياسة") }] : []),
    { key: "saved", label: `${t("السياسات المحفوظة")} (${policies.length})` },
    { key: "salaries", label: t("الرواتب المحسوبة") },
  ];
  const contracts = [...new Set([...(emps ?? []).map((e) => (e.contract_type as string | null)?.trim()), editing?.contract_type].filter((c): c is string => !!c))].sort();

  return (
    <div>
      <PageHeader module="hr" icon="budget" title={t("سياسة الرواتب")} subtitle={t("أنشئ طريقة الحساب ثم اخترها من ملف السائق")} actions={<ButtonLink href="/payroll" variant="secondary" icon="wallet">{t("العودة إلى الرواتب")}</ButtonLink>} />
      <Flash ok={sp.ok === "deleted" ? t("تم الحذف.") : sp.ok ? t("تم الحفظ.") : undefined} error={typeof sp.error === "string" ? t(sp.error) : undefined} />
      {error && <p className="mb-6 rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-800 ring-1 ring-amber-200">{t("هذه الصفحة تحتاج تحديث قاعدة البيانات 0019 أولاً.")}</p>}

      <nav className="mb-6 flex gap-1 overflow-x-auto border-b border-slate-200 print:hidden">
        {tabs.map((x) => (
          <Link key={x.key} href={`/payroll/policy?tab=${x.key}`} aria-current={tab === x.key ? "page" : undefined} className={`-mb-px whitespace-nowrap border-b-2 px-4 py-2.5 text-sm font-semibold ${tab === x.key ? "border-brand text-brand" : "border-transparent text-slate-500 hover:text-slate-800"}`}>
            {x.label}
          </Link>
        ))}
      </nav>

      {tab === "new" && !error && <PolicyForm key={editing?.id ?? "new"} policy={editing} contracts={contracts} dict={Object.fromEntries(FORM_WORDS.map((w) => [w, t(w)]))} />}

      {tab === "saved" && (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {policies.length === 0 && <Card className="md:col-span-2 xl:col-span-3"><p className="py-6 text-center text-sm text-slate-500">{t("لا توجد سياسات محفوظة بعد.")}</p></Card>}
          {policies.map((p) => (
            <section key={p.id} className="card flex flex-col p-5">
              <div className="flex items-start justify-between gap-2">
                <h2 className="font-bold text-slate-900">{p.name}</h2>
                <span className="shrink-0 rounded-md bg-indigo-50 px-2 py-0.5 text-xs font-semibold text-brand ring-1 ring-indigo-100">{t(POLICY_VEHICLE_LABELS[p.vehicle_type])}</span>
              </div>
              <p className="mt-1 text-xs text-slate-500">{t(POLICY_METHOD_LABELS[p.method])}{p.contract_type && <> · <bdi>{p.contract_type}</bdi></>}</p>
              <ul className="mt-3 space-y-1 text-sm text-slate-700">
                {rule(p).map((x) => <li key={x}>{x}</li>)}
                {Number(p.residency_deduction) > 0 && <li>{t("خصم الإقامة")}: {money(p.residency_deduction)}</li>}
                {Number(p.housing_deduction) > 0 && <li>{t("خصم السكن (لمن يسكن في سكن الشركة)")}: {money(p.housing_deduction)}</li>}
              </ul>
              {p.notes && <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-800">{p.notes}</p>}
              <div className="mt-auto flex items-center gap-3 pt-4 text-sm">
                <span className="me-auto inline-flex items-center gap-1.5 text-slate-500"><Icon name="employees" className="h-4 w-4" /> {used.get(p.id) ?? 0} {t("سائق")}</span>
                {ctx.can("hr", "edit") && <Link href={`/payroll/policy?edit=${p.id}`} className="font-semibold text-brand hover:underline">{t("تعديل")}</Link>}
                {ctx.can("hr", "delete") && !used.get(p.id) && (
                  <form action={deletePolicy}><input type="hidden" name="id" value={p.id} /><button className="font-semibold text-rose-600 hover:underline">{t("حذف")}</button></form>
                )}
              </div>
            </section>
          ))}
        </div>
      )}

      {tab === "salaries" && (
        <>
          <div className="mb-4 flex flex-wrap gap-2 print:hidden">
            {months.map((m) => <Link key={m} href={`/payroll/policy?tab=salaries&month=${m}`} className={`rounded-xl px-3.5 py-2 text-sm font-semibold ring-1 ${m === ym ? "bg-brand text-white ring-brand" : "bg-white text-slate-600 ring-slate-200"}`}>{monthName(m)}</Link>)}
          </div>
          <div className="stagger mb-6 grid grid-cols-2 gap-4 xl:grid-cols-4">
            <Kpi module="hr" icon="employees" label={t("رواتب محسوبة")} value={`${done.length} ${t("من")} ${rows.length}`} />
            <Kpi module="hr" icon="wallet" label={t("إجمالي المحسوب")} value={money(done.reduce((s, r) => s + r.net!, 0))} />
            <Kpi module="hr" icon="documents" label={t("إجمالي الملف لنفس السائقين")} value={money(both.reduce((s, r) => s + r.file!, 0))} />
            <Kpi module="hr" icon="ok" label={t("مطابق للملف")} value={`${both.filter((r) => Math.abs(r.diff!) < 0.01).length} ${t("من")} ${both.length}`} />
          </div>
          <p className="mb-4 rounded-2xl bg-sky-50 px-4 py-3 text-sm text-sky-800 ring-1 ring-sky-200">{t("رواتب محسوبة للمراجعة فقط، قبل خصم المخالفات والسلف وعجز الكاش. لم يُصرف منها شيء ولم تُسجَّل في الحسابات. الفرق الموجب يعني أن في الملف خصومات أخرى على السائق.")}</p>
          <DataTable columns={columns} rows={rows} filters={[{ key: "policy", label: t("السياسة"), options: [...new Set(rows.map((r) => r.policy).filter((x): x is string => !!x))].map((x) => ({ value: x, label: x })) }]} exportName={`salaries-${ym ?? ""}`} lang={lang} currency={t("د.ك")} pageSize={50} />
        </>
      )}
    </div>
  );
}
