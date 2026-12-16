import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { requirePerm } from "@/lib/auth";
import { getI18n } from "@/lib/i18n";
import { monthProgress, PLATFORM_COLORS, PLATFORM_LABELS, PLATFORMS, type Platform } from "@/lib/ops";
import { Card, Flash, Kpi, PageHeader, btnSecondaryCls } from "@/components/ui";
import { DataTable } from "@/components/DataTable";
import { PrintButton } from "@/components/PrintButton";
import { SubmitButton } from "@/components/SubmitButton";
import { saveRates } from "../actions";

/** Month to date per driver, and where the month is heading: orders, revenue and the salary it implies. */
export default async function PerformancePage({ searchParams }: PageProps<"/operations/performance">) {
  const ctx = await requirePerm("operations", "view");
  const sp = await searchParams;
  const { t, lang, locale, money } = await getI18n();
  const supabase = await createClient();
  const now = new Date();
  const ym = typeof sp.month === "string" && /^\d{4}-\d{2}$/.test(sp.month) ? sp.month : `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  const mp = monthProgress(ym, now);
  const company = ctx.companies.some((c) => c.id === sp.company) ? String(sp.company) : ctx.companies[0]?.id;

  const [{ data: log }, { data: emps }, { data: rates }] = await Promise.all([
    supabase.from("driver_daily").select("employee_id, company_id, work_date, platform, orders, hours, cash_collected, supervisor_id").gte("work_date", mp.from).lte("work_date", mp.to).limit(50000),
    supabase.from("employees").select("id, company_id, full_name_ar, full_name_en, employee_no, basic_salary, per_order_commission, allowances, photo_path").eq("job_type", "driver").limit(10000),
    supabase.from("platform_rates").select("company_id, platform, revenue_per_order, working_days"),
  ]);
  const rate = new Map((rates ?? []).map((r) => [`${r.company_id}|${r.platform}`, Number(r.revenue_per_order)]));
  const empMap = new Map((emps ?? []).map((e) => [e.id, e]));
  const supIds = [...new Set((log ?? []).map((x) => x.supervisor_id).filter(Boolean))] as string[];
  const { data: supRows } = supIds.length ? await supabase.from("employees").select("id, full_name_ar, full_name_en").in("id", supIds) : { data: [] };
  const supName = new Map((supRows ?? []).map((s) => [s.id, lang === "en" ? s.full_name_en || s.full_name_ar : s.full_name_ar]));

  type Agg = { orders: number; hours: number; cash: number; days: Set<string>; revenue: number; byPlat: Record<Platform, number>; sup: Map<string, number> };
  const agg = new Map<string, Agg>();
  for (const x of log ?? []) {
    const a = agg.get(x.employee_id) ?? { orders: 0, hours: 0, cash: 0, days: new Set<string>(), revenue: 0, byPlat: { talabat: 0, keeta: 0, other: 0 }, sup: new Map() };
    a.orders += x.orders;
    a.hours += Number(x.hours);
    a.cash += Number(x.cash_collected);
    if (x.orders > 0 || Number(x.hours) > 0) a.days.add(x.work_date);
    a.revenue += x.orders * (rate.get(`${x.company_id}|${x.platform}`) ?? 0);
    a.byPlat[x.platform as Platform] += x.orders;
    if (x.supervisor_id) a.sup.set(x.supervisor_id, (a.sup.get(x.supervisor_id) ?? 0) + 1);
    agg.set(x.employee_id, a);
  }

  const f = mp.factor || 1;
  const rows = [...agg.entries()].map(([id, a]) => {
    const e = empMap.get(id);
    const projOrders = Math.round(a.orders * f);
    const commission = Number(e?.per_order_commission ?? 0);
    const salary = Number(e?.basic_salary ?? 0) + Number(e?.allowances ?? 0) + commission * projOrders;
    const projRevenue = a.revenue * f;
    const mainSup = [...a.sup.entries()].sort((x, y) => y[1] - x[1])[0]?.[0];
    const mainPlat = (PLATFORMS.filter((p) => a.byPlat[p] > 0).sort((x, y) => a.byPlat[y] - a.byPlat[x])[0] ?? "talabat") as Platform;
    return {
      id,
      href: `/employees/${id}`,
      name: e ? (lang === "en" ? e.full_name_en || e.full_name_ar : e.full_name_ar) : "—",
      no: e?.employee_no ?? "",
      platform: mainPlat,
      supervisor: mainSup ? supName.get(mainSup) ?? "" : "",
      days: a.days.size,
      orders: a.orders,
      hours: Math.round(a.hours * 10) / 10,
      perHour: a.hours ? Math.round((a.orders / a.hours) * 10) / 10 : 0,
      perDay: a.days.size ? Math.round((a.orders / a.days.size) * 10) / 10 : 0,
      cash: a.cash,
      revenue: Math.round(a.revenue * 1000) / 1000,
      projOrders,
      projRevenue: Math.round(projRevenue * 1000) / 1000,
      salary: Math.round(salary * 1000) / 1000,
      margin: Math.round((projRevenue - salary) * 1000) / 1000,
    };
  });
  rows.sort((x, y) => y.orders - x.orders);

  const sum = (k: keyof (typeof rows)[number]) => rows.reduce((s, r) => s + Number(r[k] || 0), 0);
  const platTotals = PLATFORMS.map((p) => ({ p, n: [...agg.values()].reduce((s, a) => s + a.byPlat[p], 0) }));
  const allOrders = sum("orders");
  const myRates = PLATFORMS.map((p) => ({ p, v: rate.get(`${company}|${p}`) ?? 0 }));
  const noRates = myRates.every((r) => !r.v);
  const canRates = ctx.can("operations", "edit") && ctx.profile.role !== "supervisor";
  const monthLabel = new Date(mp.y, mp.m - 1, 1).toLocaleDateString(locale, { month: "long", year: "numeric" });
  const back = `/operations/performance?month=${ym}`;

  return (
    <div>
      <PageHeader
        module="operations"
        icon="income"
        title={t("أداء السائقين والراتب المتوقع")}
        subtitle={`${monthLabel} · ${mp.isCurrent ? `${t("مضى")} ${mp.elapsed} ${t("من")} ${mp.days} ${t("يوم")}` : t("شهر كامل")}`}
        actions={
          <>
            <Link href="/operations/daily" className={btnSecondaryCls}>{t("السجل اليومي")}</Link>
            <PrintButton label={t("طباعة")} />
          </>
        }
      />
      <Flash ok={sp.ok ? t("تم الحفظ.") : undefined} error={typeof sp.error === "string" ? sp.error : undefined} />

      <form className="card mb-6 flex flex-wrap items-center gap-2 p-3 md:p-4">
        <input type="month" name="month" defaultValue={ym} className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm" />
        <button className="h-10 rounded-xl bg-ink px-4 text-sm font-semibold text-white">{t("عرض")}</button>
        <div className="ms-auto flex flex-wrap gap-2">
          {platTotals.map(({ p, n }) => (
            <span key={p} className="inline-flex items-center gap-2 rounded-full bg-white px-3 py-1.5 text-sm font-semibold ring-1 ring-slate-200">
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: PLATFORM_COLORS[p] }} />
              {t(PLATFORM_LABELS[p])}: <span className="num">{n.toLocaleString()}</span>
              {allOrders > 0 && <span className="text-xs text-slate-400">({Math.round((n / allOrders) * 100)}%)</span>}
            </span>
          ))}
        </div>
      </form>

      <div className="stagger mb-6 grid grid-cols-2 gap-4 xl:grid-cols-4">
        <Kpi module="operations" icon="route" label={t("الطلبات حتى الآن")} value={allOrders.toLocaleString()} />
        <Kpi module="operations" icon="up" label={t("الطلبات المتوقعة للشهر")} value={sum("projOrders").toLocaleString()} />
        <Kpi module="operations" icon="money" label={t("الكاش المستلم من السائقين")} value={money(sum("cash"))} />
        <Kpi module="operations" icon="employees" label={t("سائقون عملوا هذا الشهر")} value={rows.length} />
        <Kpi module="finance" icon="income" label={t("الإيراد حتى الآن")} value={money(sum("revenue"))} />
        <Kpi module="finance" icon="income" label={t("الإيراد المتوقع للشهر")} value={money(sum("projRevenue"))} />
        <Kpi module="hr" icon="wallet" label={t("الرواتب المتوقعة")} value={money(sum("salary"))} />
        <Kpi module="finance" icon="costcenter" label={t("الربح المتوقع بعد الرواتب")} value={money(sum("margin"))} negative={sum("margin") < 0} />
      </div>

      {noRates && (
        <p className="mb-6 rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-800 ring-1 ring-amber-200">
          {t("لم يتم إدخال سعر الطلب لكل منصة بعد، لذلك الإيراد المتوقع صفر. أدخله في الأسفل.")}
        </p>
      )}

      <DataTable
        lang={lang}
        exportName={`drivers-${ym}`}
        pageSize={50}
        rows={rows.map((r) => ({ ...r, platform: t(PLATFORM_LABELS[r.platform]) }))}
        columns={[
          { key: "name", label: t("السائق"), href: "{href}", bold: true },
          { key: "platform", label: t("مكان العمل") },
          { key: "supervisor", label: t("المشرف المسؤول") },
          { key: "days", label: t("أيام العمل"), type: "number" },
          { key: "orders", label: t("الطلبات"), type: "number" },
          { key: "hours", label: t("الساعات"), type: "number" },
          { key: "perHour", label: t("طلب / ساعة"), type: "number" },
          { key: "cash", label: t("الكاش المستلم"), type: "money" },
          { key: "projOrders", label: t("الطلبات المتوقعة"), type: "number" },
          { key: "projRevenue", label: t("الإيراد المتوقع"), type: "money" },
          { key: "salary", label: t("الراتب المتوقع"), type: "money" },
          { key: "margin", label: t("الربح المتوقع"), type: "money" },
        ]}
      />

      <Card className="mt-6" title={t("طريقة الحساب")}>
        <ul className="list-disc space-y-1.5 ps-5 text-sm text-slate-600">
          <li>{t("الطلبات المتوقعة = طلبات الشهر حتى اليوم ÷ الأيام التي مضت × أيام الشهر.")}</li>
          <li>{t("الإيراد = عدد الطلبات × سعر الطلب في المنصة التي عمل عليها.")}</li>
          <li>{t("الراتب المتوقع = الراتب الأساسي + البدلات + (العمولة لكل طلب × الطلبات المتوقعة)، من ملف السائق.")}</li>
        </ul>
      </Card>

      {canRates && company && (
        <form action={saveRates} className="card mt-6 p-5 print:hidden">
          <input type="hidden" name="company_id" value={company} />
          <input type="hidden" name="back" value={back} />
          <div className="mb-3 font-bold text-slate-900">{t("سعر الطلب لكل منصة (ما تدفعه المنصة للشركة)")}</div>
          <div className="grid gap-3 sm:grid-cols-3">
            {myRates.map(({ p, v }) => (
              <label key={p} className="block text-sm">
                <span className="mb-1 block font-semibold" style={{ color: PLATFORM_COLORS[p] }}>{t(PLATFORM_LABELS[p])} ({t("د.ك")})</span>
                <input name={`rate_${p}`} defaultValue={v || ""} inputMode="decimal" placeholder="0.000" className="num h-10 w-full rounded-xl border border-slate-200 bg-white px-3" />
              </label>
            ))}
          </div>
          <div className="mt-4"><SubmitButton>{t("حفظ الأسعار")}</SubmitButton></div>
        </form>
      )}
    </div>
  );
}
