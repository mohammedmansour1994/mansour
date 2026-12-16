import { createClient } from "@/lib/supabase/server";
import { getCtx } from "@/lib/auth";
import { getI18n } from "@/lib/i18n";
import { upcomingExpiries } from "@/lib/expiries";
import { accountTotals, lastMonths, loadGl, sumType } from "@/lib/gl";
import { EMP_STATUS_LABELS, VEHICLE_STATUS_LABELS } from "@/lib/labels";
import { CHART_COLORS } from "@/lib/theme";
import { Card, Flash, Kpi } from "@/components/ui";
import { DataTable } from "@/components/DataTable";
import { Icon } from "@/components/Icon";
import { PartnerLogo } from "@/components/PartnerLogo";
import { buildModules } from "@/lib/nav";
import { getBranding } from "@/lib/branding";
import Link from "next/link";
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

  const [branding, emps, vehs, groups, expiries, fin] = await Promise.all([
    getBranding(),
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

  const modules = buildModules(ctx, t).filter((m) => m.key !== "home");
  const today = new Date().toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  const quick = [
    ...(ctx.has("pr.create") ? [{ href: "/finance/requests/new", icon: "request", label: t("طلب صرف جديد") }] : []),
    ...(canFin ? [{ href: "/finance/expense", icon: "money", label: t("تسجيل مصروف / إيراد") }] : []),
    ...(ctx.can("hr", "create") ? [{ href: "/employees/new", icon: "plus", label: t("إضافة موظف / سائق") }] : []),
    ...(ctx.has("reports.view") || ctx.has("reports.board") ? [{ href: "/finance/reports/board", icon: "board", label: t("تقرير مجلس الإدارة") }] : []),
  ].slice(0, 4);

  return (
    <div>
      {/* Hero */}
      <section className="rise relative mb-6 overflow-hidden rounded-3xl p-6 text-white shadow-xl ring-1 ring-white/5 md:p-8" style={{ background: "linear-gradient(135deg, #0a2b2a 0%, #0d453f 55%, #0b302e 100%)" }}>
        <div aria-hidden className="pointer-events-none absolute -end-24 -top-24 h-72 w-72 rounded-full bg-teal-400/20 blur-3xl" />
        <div aria-hidden className="pointer-events-none absolute -bottom-32 start-1/3 h-72 w-72 rounded-full bg-coral/15 blur-3xl" />
        <svg aria-hidden className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.07]" preserveAspectRatio="none" viewBox="0 0 400 120">
          <path d="M-10 90 C 60 20, 120 120, 200 60 S 330 10, 410 50" fill="none" stroke="white" strokeWidth="1.2" strokeDasharray="4 5" />
          <path d="M-10 110 C 80 60, 160 130, 240 90 S 350 60, 410 90" fill="none" stroke="white" strokeWidth="1" />
        </svg>
        <div className="relative flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
          <div>
            <div className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs text-teal-100">
              <Icon name="sparkle" className="h-3.5 w-3.5" /> {today}
            </div>
            <h1 className="text-[28px] font-bold leading-tight md:text-[32px]">{`${greet}${name ? `، ${name}` : ""}`}</h1>
            <p className="mt-1 text-sm text-teal-100/80">{t("نظرة شاملة على الشركة اليوم")}</p>
          </div>
          {quick.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {quick.map((q) => (
                <Link key={q.href} href={q.href} className="inline-flex items-center gap-2 rounded-xl bg-white/10 px-3.5 py-2.5 text-sm font-medium text-white ring-1 ring-white/15 transition hover:bg-white/20">
                  <Icon name={q.icon} className="h-4 w-4" /> {q.label}
                </Link>
              ))}
            </div>
          )}
        </div>
        {branding.partners.length > 0 && (
          <div className="relative mt-6 flex flex-wrap items-center gap-2 border-t border-white/10 pt-4">
            <span className="me-1 text-xs text-teal-100/70">{t("شركاؤنا")}</span>
            {branding.partners.map((p) => <PartnerLogo key={p.id ?? p.name} p={p} lang={lang} size="sm" />)}
          </div>
        )}
      </section>

      {/* Workspaces */}
      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        {modules.map((m) => (
          <Link key={m.key} href={m.sections[0].items[0].href} className="card rise-2 group flex flex-col gap-3 p-4 transition hover:-translate-y-0.5 hover:shadow-lg">
            <span className="grid h-11 w-11 place-items-center rounded-2xl text-white shadow-md transition group-hover:scale-105" style={{ background: m.color }}>
              <Icon name={m.icon} className="h-5 w-5" />
            </span>
            <span>
              <span className="block font-semibold text-slate-800">{m.label}</span>
              <span className="mt-0.5 block text-xs leading-snug text-slate-500">{m.desc}</span>
            </span>
          </Link>
        ))}
      </div>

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
