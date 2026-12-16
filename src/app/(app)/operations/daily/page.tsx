import { createClient } from "@/lib/supabase/server";
import { requirePerm } from "@/lib/auth";
import { getI18n } from "@/lib/i18n";
import { defaultPlatform, PLATFORM_LABELS, PLATFORMS } from "@/lib/ops";
import { Flash, Kpi, PageHeader, btnSecondaryCls } from "@/components/ui";
import { DailyGrid, type GridRow } from "./DailyGrid";
import Link from "next/link";

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export default async function DailyPage({ searchParams }: PageProps<"/operations/daily">) {
  const ctx = await requirePerm("operations", "view");
  const sp = await searchParams;
  const { t, lang, locale, money } = await getI18n();
  const supabase = await createClient();
  const date = typeof sp.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(sp.date) ? sp.date : iso(new Date());
  const groupFilter = typeof sp.group === "string" ? sp.group : "";
  const d = new Date(date + "T00:00:00");
  const prev = iso(new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1));
  const next = iso(new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1));

  const [{ data: drivers }, { data: groups }, { data: sups }, { data: entries }] = await Promise.all([
    supabase
      .from("employees")
      .select("id, company_id, full_name_ar, full_name_en, employee_no, group_id, talabat_account, keeta_account, other_platform_account")
      .eq("job_type", "driver")
      .eq("status", "active")
      .order("full_name_ar")
      .limit(5000),
    supabase.from("driver_groups").select("id, name, platform, supervisor_id").order("name"),
    supabase.from("employees").select("id, full_name_ar, full_name_en").eq("job_type", "supervisor").neq("status", "terminated").order("full_name_ar"),
    supabase.from("driver_daily").select("id, employee_id, platform, orders, hours, supervisor_id, cash_collected, notes").eq("work_date", date).limit(10000),
  ]);
  const gMap = new Map((groups ?? []).map((g) => [g.id, g]));
  const byEmp = new Map<string, NonNullable<typeof entries>[number]>();
  for (const e of entries ?? []) if (!byEmp.has(e.employee_id)) byEmp.set(e.employee_id, e);
  const name = (x: { full_name_ar: string; full_name_en: string | null }) => (lang === "en" ? x.full_name_en || x.full_name_ar : x.full_name_ar);

  const rows: GridRow[] = (drivers ?? [])
    .filter((e) => !groupFilter || e.group_id === groupFilter || (groupFilter === "none" && !e.group_id))
    .map((e) => {
      const g = e.group_id ? gMap.get(e.group_id) : undefined;
      const x = byEmp.get(e.id);
      return {
        id: x?.id ?? null,
        employee_id: e.id,
        company_id: e.company_id,
        name: name(e),
        no: e.employee_no ?? "",
        group: g?.name ?? "",
        platform: (x?.platform as GridRow["platform"]) ?? defaultPlatform(e, g?.platform),
        orders: x?.orders ?? 0,
        hours: Number(x?.hours ?? 0),
        supervisor_id: x?.supervisor_id ?? g?.supervisor_id ?? null,
        cash_collected: Number(x?.cash_collected ?? 0),
        notes: x?.notes ?? "",
      };
    });

  const E = entries ?? [];
  const totOrders = E.reduce((s, x) => s + x.orders, 0);
  const totHours = E.reduce((s, x) => s + Number(x.hours), 0);
  const totCash = E.reduce((s, x) => s + Number(x.cash_collected), 0);
  const worked = new Set(E.filter((x) => x.orders > 0 || Number(x.hours) > 0).map((x) => x.employee_id)).size;
  const canSave = ctx.can("operations", "create") || ctx.can("operations", "edit");
  const back = `/operations/daily?date=${date}${groupFilter ? `&group=${groupFilter}` : ""}`;
  const dayLabel = d.toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long", year: "numeric" });

  return (
    <div>
      <PageHeader
        module="operations"
        icon="route"
        title={t("السجل اليومي للسائقين")}
        subtitle={t("عدد الطلبات وساعات العمل والكاش لكل سائق في اليوم")}
        actions={
          <>
            <Link href={`/operations/report?date=${date}`} className={btnSecondaryCls}>
              {t("التقرير اليومي وتسليم الكاش")}
            </Link>
            <Link href="/operations/performance" className={btnSecondaryCls}>
              {t("أداء الشهر والراتب المتوقع")}
            </Link>
          </>
        }
      />
      <Flash ok={sp.ok ? `${t("تم الحفظ.")} (${sp.ok})` : undefined} error={typeof sp.error === "string" ? sp.error : undefined} />

      <form className="card mb-6 flex flex-wrap items-center gap-2 p-3 md:p-4">
        <Link href={`/operations/daily?date=${prev}${groupFilter ? `&group=${groupFilter}` : ""}`} className="grid h-10 w-10 place-items-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50" aria-label={t("اليوم السابق")}>
          {lang === "ar" ? "›" : "‹"}
        </Link>
        <input type="date" name="date" defaultValue={date} className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm" />
        <Link href={`/operations/daily?date=${next}${groupFilter ? `&group=${groupFilter}` : ""}`} className="grid h-10 w-10 place-items-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50" aria-label={t("اليوم التالي")}>
          {lang === "ar" ? "‹" : "›"}
        </Link>
        <select name="group" defaultValue={groupFilter} className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm">
          <option value="">{t("كل المجموعات")}</option>
          {(groups ?? []).map((g) => (
            <option key={g.id} value={g.id}>{g.name}</option>
          ))}
          <option value="none">{t("بدون مجموعة")}</option>
        </select>
        <button className="h-10 rounded-xl bg-ink px-4 text-sm font-semibold text-white">{t("عرض")}</button>
        <span className="ms-auto text-sm font-semibold text-slate-600">{dayLabel}</span>
      </form>

      <div className="stagger mb-6 grid grid-cols-2 gap-4 xl:grid-cols-4">
        <Kpi module="operations" icon="route" label={t("طلبات اليوم")} value={totOrders.toLocaleString()} />
        <Kpi module="operations" icon="employees" label={t("سائقون عملوا اليوم")} value={`${worked} ${t("من")} ${rows.length}`} />
        <Kpi module="operations" icon="clock" label={t("ساعات العمل")} value={totHours.toLocaleString()} />
        <Kpi module="operations" icon="money" label={t("الكاش المستلم")} value={money(totCash)} />
      </div>

      <DailyGrid
        rows={rows}
        date={date}
        back={back}
        canSave={canSave}
        supervisors={(sups ?? []).map((s) => ({ id: s.id, name: name(s) }))}
        platforms={PLATFORMS.map((p) => ({ value: p, label: t(PLATFORM_LABELS[p]) }))}
        labels={{
          driver: t("السائق"),
          group: t("المجموعة"),
          platform: t("مكان العمل"),
          orders: t("عدد الطلبات"),
          hours: t("ساعات العمل"),
          supervisor: t("المشرف المسؤول"),
          cash: t("الكاش المستلم (د.ك)"),
          notes: t("ملاحظات"),
          save: t("حفظ اليوم"),
          saving: t("جارٍ الحفظ…"),
          search: t("بحث…"),
          none: t("—"),
          filled: t("سائق تم إدخاله"),
          tip: t("اكتب الأرقام ثم اضغط حفظ. Enter ينقلك للسائق التالي."),
          empty: t("لا يوجد سائقون نشطون."),
        }}
      />
    </div>
  );
}
