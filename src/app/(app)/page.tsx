import { createClient } from "@/lib/supabase/server";
import { getCtx } from "@/lib/auth";
import { getI18n } from "@/lib/i18n";
import { upcomingExpiries } from "@/lib/expiries";
import { accountTotals, lastMonths, loadGl, sumType } from "@/lib/gl";
import { EMP_STATUS_LABELS, VEHICLE_STATUS_LABELS } from "@/lib/labels";
import { CHART_COLORS } from "@/lib/theme";
import { Card, Flash, Kpi, PageHeader } from "@/components/ui";
import { DataTable } from "@/components/DataTable";
import { Donut, TrendChart } from "@/components/Charts";

export default async function Dashboard({ searchParams }: PageProps<"/">) {
  const ctx = await getCtx();
  const sp = await searchParams;
  const { t, lang, locale, money } = await getI18n();
  const supabase = await createClient();
  const canHr = ctx.can("hr", "view");
  const canFleet = ctx.can("fleet", "view");
  const canOps = ctx.can("operations", "view");
  const canFin = ctx.can("finance", "view");
  const months = lastMonths(6);

  const [emps, vehs, groups, expiries, fin] = await Promise.all([
    canHr ? supabase.from("employees").select("job_type, status").limit(20000) : Promise.resolve({ data: [] as { job_type: string; status: string }[] }),
    canFleet
      ? supabase.from("vehicles").select("status, current_driver_id").limit(20000)
      : Promise.resolve({ data: [] as { status: string; current_driver_id: string | null }[] }),
    canOps ? supabase.from("driver_groups").select("id", { count: "exact", head: true }) : Promise.resolve({ count: 0 }),
    upcomingExpiries(ctx, 30),
    canFin
      ? (async () => {
          const gl = await loadGl(supabase);
          const tots = await Promise.all(months.map((m) => accountTotals(supabase, null, m.from, m.to)));
          return tots.map((x, i) => {
            const r = sumType(gl, x, "revenue");
            const e = sumType(gl, x, "expense");
            return {
              label: new Date(months[i].year, months[i].month - 1, 1).toLocaleDateString(locale, { month: "short" }),
              revenue: Math.round(r),
              expense: Math.round(e),
              profit: Math.round(r - e),
            };
          });
        })()
      : Promise.resolve(null),
  ]);

  const E = emps.data ?? [];
  const V = vehs.data ?? [];
  const activeDrivers = E.filter((e) => e.job_type === "driver" && e.status === "active").length;
  const staff = E.filter((e) => e.job_type !== "driver" && e.status === "active").length;
  const activeV = V.filter((v) => v.status === "active");
  const noDriver = activeV.filter((v) => !v.current_driver_id).length;
  const expired = expiries.filter((e) => e.date < new Date().toISOString().slice(0, 10)).length;
  const thisMonth = fin?.[fin.length - 1];

  const statusDonut = (rows: { status: string }[], labels: Record<string, string>) =>
    Object.entries(labels)
      .map(([k, l]) => ({ name: t(l), value: rows.filter((r) => r.status === k).length }))
      .filter((d) => d.value > 0);

  const name = ctx.profile.full_name ?? "";
  const hour = new Date().getHours();
  const greet = hour < 12 ? t("صباح الخير") : t("مساء الخير");

  return (
    <div>
      <PageHeader module="home" icon="dashboard" title={`${greet}${name ? `، ${name}` : ""}`} subtitle={t("نظرة شاملة على الشركة اليوم")} />
      <Flash error={sp.denied ? t("لا تملك صلاحية لفتح تلك الصفحة.") : undefined} />

      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-3 xl:grid-cols-6">
        {canHr && <Kpi module="hr" icon="employees" label={t("سائقون نشطون")} value={activeDrivers} href="/employees?type=driver" />}
        {canHr && <Kpi module="hr" icon="users" label={t("مشرفون وإداريون")} value={staff} href="/employees" />}
        {canOps && <Kpi module="operations" icon="groups" label={t("مجموعات")} value={groups.count ?? 0} href="/groups" />}
        {canFleet && <Kpi module="fleet" icon="vehicles" label={t("سيارات تعمل")} value={activeV.length} href="/vehicles" />}
        {canFleet && <Kpi module="fleet" icon="bad" label={t("سيارات بدون سائق")} value={noDriver} negative={noDriver > 0} href="/vehicles" />}
        <Kpi module="documents" icon="bell" label={t("تنبيهات الانتهاء")} value={expiries.length} negative={expired > 0} href="/documents?expiring=1" />
      </div>

      {fin && thisMonth && (
        <>
          <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Kpi module="finance" icon="income" label={t("إيرادات الشهر")} value={money(thisMonth.revenue)} href="/finance" />
            <Kpi module="finance" icon="receipt" label={t("مصروفات الشهر")} value={money(thisMonth.expense)} href="/finance" />
            <Kpi module="finance" icon="money" label={t("صافي ربح الشهر")} value={money(thisMonth.profit)} negative={thisMonth.profit < 0} href="/finance" />
          </div>
          <Card title={t("الأداء المالي")} subtitle={t("آخر 6 أشهر")}>
            <TrendChart data={fin} rtl={lang === "ar"} locale={locale} labels={{ revenue: t("الإيرادات"), expense: t("المصروفات"), profit: t("صافي الربح") }} />
          </Card>
        </>
      )}

      {(canHr || canFleet) && (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
          {canHr && E.length > 0 && (
            <Card title={t("حالة الموظفين والسائقين")}>
              <Donut data={statusDonut(E, EMP_STATUS_LABELS)} locale={locale} colors={["#059669", "#f59e0b", "#e11d48", "#64748b"]} center={t("موظف")} />
            </Card>
          )}
          {canFleet && V.length > 0 && (
            <Card title={t("حالة الأسطول")}>
              <Donut data={statusDonut(V, VEHICLE_STATUS_LABELS)} locale={locale} colors={CHART_COLORS} center={t("مركبة")} />
            </Card>
          )}
        </div>
      )}

      <h2 className="mb-3 text-[16px] font-semibold text-slate-800">{t("تنبيهات الانتهاء (المنتهي والقريب من الانتهاء)")}</h2>
      <DataTable
            lang={lang}
            exportName="expiries"
            pageSize={10}
            rows={expiries.map((e, i) => ({
              id: String(i),
              item: t(e.label),
              who: e.who.startsWith("سيارة ") ? `${t("سيارة")} ${e.who.slice(6)}` : t(e.who),
              href: e.href,
              date: e.date,
            }))}
            columns={[
              { key: "item", label: t("البند"), bold: true },
              { key: "who", label: t("الخاص بـ"), href: "{href}" },
              { key: "date", label: t("تاريخ الانتهاء"), type: "expiry" },
            ]}
          />
    </div>
  );
}
