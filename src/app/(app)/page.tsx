import { createClient } from "@/lib/supabase/server";
import { getCtx } from "@/lib/auth";
import { getI18n } from "@/lib/i18n";
import { upcomingExpiries } from "@/lib/expiries";
import { accLabel, accountTotals, lastMonths, loadGl, rolledBalance, sumType, todayIso } from "@/lib/gl";
import { EMP_STATUS_LABELS, VEHICLE_STATUS_LABELS } from "@/lib/labels";
import { CHART_COLORS, MODULE_THEME, type ModuleKey } from "@/lib/theme";
import { Card, Flash, Kpi } from "@/components/ui";
import { DataTable } from "@/components/DataTable";
import { Icon } from "@/components/Icon";
import { DeliveryScene, Dots } from "@/components/Illustrations";
import { PartnerLogo } from "@/components/PartnerLogo";
import { buildModules } from "@/lib/nav";
import { unreadCount } from "@/lib/unread";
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

  type Emp = { job_type: string; status: string; group_id: string | null; talabat_account: string | null; keeta_account: string | null };
  // One chart of accounts load shared by both finance blocks, fetched alongside the totals.
  const glP = canFin ? loadGl(supabase) : null;
  const [unread, branding, emps, vehs, groups, expiries, fin, platGroups, position] = await Promise.all([
    unreadCount(ctx.profile.id),
    getBranding(),
    canHr
      ? supabase.from("employees").select("job_type, status, group_id, talabat_account, keeta_account").limit(20000).returns<Emp[]>()
      : Promise.resolve({ data: [] as Emp[] }),
    canFleet
      ? supabase.from("vehicles").select("status, current_driver_id").limit(20000)
      : Promise.resolve({ data: [] as { status: string; current_driver_id: string | null }[] }),
    canOps ? supabase.from("driver_groups").select("id", { count: "exact", head: true }) : Promise.resolve({ count: 0 }),
    upcomingExpiries(ctx, 30),
    canFin
      ? (async () => {
          const [gl, ...tots] = await Promise.all([glP!, ...months.map((m) => accountTotals(supabase, null, m.from, m.to))]);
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
    canHr || canOps
      ? supabase.from("driver_groups").select("id, platform").limit(5000)
      : Promise.resolve({ data: [] as { id: string; platform: string | null }[] }),
    canFin
      ? (async () => {
          const [gl, tot] = await Promise.all([glP!, accountTotals(supabase, null, null, todayIso())]);
          const cashTop = gl.all.filter((a) => a.is_cash && !(a.parent_id && gl.byId.get(a.parent_id)?.is_cash));
          const cash = cashTop.map((a) => ({ id: a.id, label: accLabel(a, lang), value: rolledBalance(gl, tot, a) }));
          const rows = ["1131", "1132", "1140", "1145", "1147"]
            .map((c) => gl.byCode.get(c))
            .filter((a): a is NonNullable<typeof a> => !!a)
            .map((a) => ({ id: a.id, label: accLabel(a, lang), value: rolledBalance(gl, tot, a) }));
          return {
            cash,
            cashTotal: cash.reduce((x, r) => x + r.value, 0),
            rows,
            liabilities: sumType(gl, tot, "liability"),
          };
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

  // Active drivers per platform: the driver's own platform account, or the platform of their group
  const gPlat = new Map((platGroups.data ?? []).map((g) => [g.id, (g.platform ?? "").toLowerCase()]));
  const onPlat = (e: Emp, acc: string | null, words: string[]) =>
    !!acc?.trim() || (e.group_id ? words.some((w) => (gPlat.get(e.group_id!) ?? "").includes(w)) : false);
  const drivers = E.filter((e) => e.job_type === "driver" && e.status === "active");
  const talabatN = drivers.filter((e) => onPlat(e, e.talabat_account, ["طلبات", "talabat"])).length;
  const keetaN = drivers.filter((e) => onPlat(e, e.keeta_account, ["كيتا", "keeta"])).length;
  const partner = (code: string, fallback: string, color: string) =>
    branding.partners.find((p) => p.code === code) ?? { code, name: fallback, name_en: null, logo: null, color };
  const vCount = (st: string) => V.filter((v) => v.status === st).length;

  const statusDonut = (rows: { status: string }[], labels: Record<string, string>) =>
    Object.entries(labels)
      .map(([k, l]) => ({ name: t(l), value: rows.filter((r) => r.status === k).length }))
      .filter((d) => d.value > 0);

  const name = ctx.profile.full_name ?? "";
  const hour = new Date().getHours();
  const greet = hour < 12 ? t("صباح الخير") : t("مساء الخير");

  const all = buildModules(ctx, t);
  const homeItems = all.find((m) => m.key === "home")?.sections.flatMap((x) => x.items) ?? [];
  const apps: { key: string; href: string; label: string; desc: string; icon: string; badge?: number }[] = [
    ...all.filter((m) => m.key !== "home").map((m) => ({ key: m.key, href: m.sections[0].items[0].href, label: m.label, desc: m.desc, icon: m.icon })),
    ...homeItems
      .filter((i) => i.href !== "/")
      .map((i) => ({ key: "home", href: i.href, label: i.label, desc: i.href === "/notifications" ? t("طلبات بانتظارك وتنبيهات") : i.href === "/import" ? t("رفع ملفات الموظفين والسيارات") : t("ابحث في كل النظام"), icon: i.icon, badge: i.href === "/notifications" ? unread : undefined })),
  ];
  const today = new Date().toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  const quick = [
    ...(ctx.has("pr.create") ? [{ href: "/finance/requests/new", icon: "request", label: t("طلب صرف جديد") }] : []),
    ...(canFin ? [{ href: "/finance/expense", icon: "money", label: t("تسجيل مصروف / إيراد") }] : []),
    ...(ctx.can("hr", "create") ? [{ href: "/employees/new", icon: "plus", label: t("إضافة موظف / سائق") }] : []),
    ...(ctx.has("reports.view") || ctx.has("reports.board") ? [{ href: "/finance/reports/board", icon: "board", label: t("تقرير مجلس الإدارة") }] : []),
  ].slice(0, 4);

  return (
    <div>
      {/* App launcher: every section the person may open, like apps on a phone */}
      <section className="rise card relative mb-6 overflow-hidden p-5 md:p-8">
        <div aria-hidden className="pointer-events-none absolute -end-24 -top-24 h-64 w-64 rounded-full bg-indigo-400/10 blur-3xl" />
        <div className="relative mb-6 flex items-end justify-between gap-3">
          <div>
            <h2 className="text-[20px] font-extrabold text-slate-900 md:text-[22px]">{t("أقسام النظام")}</h2>
            <p className="text-sm text-slate-500">{t("اختر القسم للدخول إليه")}</p>
          </div>
          <span className="rounded-full bg-gold/15 px-3 py-1 text-xs font-semibold text-amber-700">{apps.length} {t("قسم")}</span>
        </div>
        <div className="stagger relative grid grid-cols-3 gap-x-3 gap-y-7 sm:grid-cols-4 xl:grid-cols-8">
          {apps.map((m) => {
            const key = (m.href === "/import" ? "finance" : m.key in MODULE_THEME ? m.key : "home") as ModuleKey;
            const th = MODULE_THEME[key];
            return (
              <Link key={m.key + m.href} href={m.href} className="group flex flex-col items-center text-center">
                <span className="app-icon rounded-[24px] transition duration-300 group-hover:-translate-y-1.5 group-hover:scale-105 md:rounded-[28px]" style={{ ["--glow" as string]: th.grad[2] }}>
                <span
                  className="relative grid h-[74px] w-[74px] place-items-center overflow-hidden rounded-[24px] text-white ring-1 ring-white/30 md:h-[92px] md:w-[92px] md:rounded-[28px]"
                  style={{ background: `linear-gradient(145deg, ${th.grad[2]} -20%, ${th.grad[1]} 45%, ${th.grad[0]} 120%)`, boxShadow: `0 14px 28px -12px ${th.grad[1]}, inset 0 1px 0 rgb(255 255 255 / 0.35)` }}
                >
                  <span aria-hidden className="absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-white/25 to-transparent" />
                  <Icon name={m.icon} className="relative h-8 w-8 md:h-10 md:w-10" />
                  {m.badge ? (
                    <span className="absolute end-1.5 top-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-gold px-1 text-[10.5px] font-extrabold text-[#0d1033]">{m.badge > 99 ? "99+" : m.badge}</span>
                  ) : null}
                </span>
                </span>
                <span className="mt-2.5 text-[13.5px] font-bold leading-tight text-slate-800 md:text-[14.5px]">{m.label}</span>
                <span className="mt-0.5 hidden max-w-[150px] text-[11.5px] leading-snug text-slate-500 md:block">{m.desc}</span>
              </Link>
            );
          })}
        </div>
      </section>

      {/* ERP snapshot: liquidity, balances, drivers per platform, fleet */}
      {(position || canHr || canFleet) && (
        <section className="rise-2 mb-8">
          <div className="mb-3 flex items-end justify-between">
            <div>
              <h2 className="text-[20px] font-extrabold text-slate-900">{t("ملخص الشركة الآن")}</h2>
              <p className="text-sm text-slate-500">{t("السيولة والأرصدة والسائقون والأسطول في لحظة واحدة")}</p>
            </div>
          </div>
          <div className="stagger grid gap-4 lg:grid-cols-2 xl:grid-cols-4">
            {position && (
              <Link
                href="/finance/accounts"
                className="group relative overflow-hidden rounded-3xl p-6 text-white shadow-xl transition hover:-translate-y-0.5"
                style={{ background: "linear-gradient(150deg, #0a0c2b 0%, #1e1b6b 70%, #3730a3 130%)", boxShadow: "0 24px 40px -24px rgb(30 27 107 / 0.8)" }}
              >
                <Dots className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.06]" />
                <div aria-hidden className="pointer-events-none absolute -end-10 -top-10 h-40 w-40 rounded-full bg-gold/25 blur-2xl" />
                <div className="relative flex items-center gap-2 text-sm text-indigo-100/80">
                  <span className="grid h-9 w-9 place-items-center rounded-xl bg-gold text-[#0d1033]"><Icon name="wallet" className="h-[18px] w-[18px]" /></span>
                  {t("الرصيد المتوفر في البنوك والصندوق")}
                </div>
                <div className="num relative mt-4 text-[30px] font-extrabold leading-none text-amber-200">{money(position.cashTotal)}</div>
                <ul className="relative mt-5 space-y-2 border-t border-white/10 pt-4 text-sm">
                  {position.cash.map((c) => (
                    <li key={c.id} className="flex items-center justify-between gap-3">
                      <span className="text-indigo-100/80">{c.label}</span>
                      <span className="num whitespace-nowrap font-bold">{money(c.value)}</span>
                    </li>
                  ))}
                </ul>
              </Link>
            )}
            {position && (
              <div className="card p-6">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-600">
                  <span className="grid h-9 w-9 place-items-center rounded-xl bg-emerald-600 text-white"><Icon name="accounts" className="h-[18px] w-[18px]" /></span>
                  {t("أرصدة الحسابات")}
                </div>
                <ul className="mt-4 space-y-2.5 text-sm">
                  {position.rows.map((r) => (
                    <li key={r.id} className="flex items-center justify-between gap-3">
                      <span className="text-slate-600">{r.label}</span>
                      <span className="num whitespace-nowrap font-bold text-slate-900">{money(r.value)}</span>
                    </li>
                  ))}
                  <li className="flex items-center justify-between gap-3 border-t border-slate-100 pt-2.5">
                    <span className="font-semibold text-slate-700">{t("إجمالي الالتزامات")}</span>
                    <span className="num whitespace-nowrap font-extrabold text-coral">{money(position.liabilities)}</span>
                  </li>
                </ul>
              </div>
            )}
            {canHr && (
              <Link href="/employees?type=driver" className="card group p-6 transition hover:-translate-y-0.5">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-600">
                  <span className="grid h-9 w-9 place-items-center rounded-xl bg-fuchsia-600 text-white"><Icon name="employees" className="h-[18px] w-[18px]" /></span>
                  {t("السائقون الفعّالون حسب المنصة")}
                </div>
                <div className="num mt-3 text-[30px] font-extrabold leading-none text-slate-900">{activeDrivers}</div>
                <div className="text-xs text-slate-500">{t("سائق فعّال")}</div>
                <div className="mt-4 space-y-3">
                  {[
                    { p: partner("talabat", "طلبات", "#ff5a00"), n: talabatN },
                    { p: partner("keeta", "كيتا", "#ffd000"), n: keetaN },
                  ].map(({ p, n }) => (
                    <div key={p.code}>
                      <div className="flex items-center justify-between">
                        <PartnerLogo p={p} lang={lang} size="sm" />
                        <span className="num text-lg font-extrabold text-slate-900">{n}</span>
                      </div>
                      <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-100">
                        <div className="h-full rounded-full" style={{ width: `${activeDrivers ? Math.round((n / activeDrivers) * 100) : 0}%`, background: p.color ?? "#4f46e5" }} />
                      </div>
                    </div>
                  ))}
                </div>
              </Link>
            )}
            {canFleet && (
              <Link href="/vehicles" className="card group p-6 transition hover:-translate-y-0.5">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-600">
                  <span className="grid h-9 w-9 place-items-center rounded-xl bg-teal-600 text-white"><Icon name="vehicles" className="h-[18px] w-[18px]" /></span>
                  {t("السيارات")}
                </div>
                <div className="num mt-3 text-[30px] font-extrabold leading-none text-slate-900">{V.length}</div>
                <div className="text-xs text-slate-500">{t("إجمالي المركبات")}</div>
                <div className="mt-4 grid grid-cols-2 gap-2 text-center">
                  {[
                    { l: t("تعمل"), n: vCount("active"), c: "text-emerald-600 bg-emerald-50" },
                    { l: t("بدون سائق"), n: noDriver, c: "text-amber-700 bg-amber-50" },
                    { l: t("في الصيانة"), n: vCount("maintenance"), c: "text-orange-700 bg-orange-50" },
                    { l: t("متوقفة"), n: vCount("stopped"), c: "text-rose-700 bg-rose-50" },
                  ].map((x) => (
                    <div key={x.l} className={`rounded-2xl px-2 py-2.5 ${x.c}`}>
                      <div className="num text-xl font-extrabold">{x.n}</div>
                      <div className="text-[11px] font-medium">{x.l}</div>
                    </div>
                  ))}
                </div>
              </Link>
            )}
          </div>
        </section>
      )}

      {/* Hero */}
      <section
        className="rise-2 shine relative mb-8 overflow-hidden rounded-[32px] text-white shadow-2xl ring-1 ring-white/10"
        style={{ background: "linear-gradient(120deg, #0a0c2b 0%, #1e1b6b 50%, #4f46e5 115%)", boxShadow: "0 30px 60px -30px rgb(79 70 229 / 0.55)" }}
      >
        <Dots className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.07]" />
        <div aria-hidden className="pointer-events-none absolute -start-20 -top-24 h-80 w-80 rounded-full bg-indigo-300/20 blur-3xl" />
        <div aria-hidden className="pointer-events-none absolute -bottom-28 end-1/4 h-80 w-80 rounded-full bg-gold/25 blur-3xl" />
        <div className="relative z-[1] grid items-end gap-2 lg:grid-cols-[1.15fr_1fr]">
          <div className="p-6 md:p-9">
            <div className="mb-3 inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs text-indigo-50 ring-1 ring-white/15 backdrop-blur">
              <Icon name="sparkle" className="h-3.5 w-3.5 text-amber-300" /> {today}
            </div>
            <h1 className="text-[30px] font-extrabold leading-[1.15] md:text-[40px]">
              {greet}
              {name && <span className="block bg-gradient-to-l from-amber-200 via-white to-indigo-200 bg-clip-text text-transparent">{name}</span>}
            </h1>
            <p className="mt-2 max-w-md text-[15px] text-indigo-50/80">{t("نظرة شاملة على الشركة اليوم")}</p>
            {quick.length > 0 && (
              <div className="mt-6 flex flex-wrap gap-2">
                {quick.map((q, i) => (
                  <Link
                    key={q.href}
                    href={q.href}
                    className={`inline-flex items-center gap-2 rounded-2xl px-4 py-2.5 text-sm font-semibold transition hover:-translate-y-0.5 ${
                      i === 0 ? "bg-gold text-[#0d1033] shadow-lg shadow-gold/30 hover:bg-amber-300" : "bg-white/10 text-white ring-1 ring-white/20 backdrop-blur hover:bg-white/20"
                    }`}
                  >
                    <Icon name={q.icon} className="h-4 w-4" /> {q.label}
                  </Link>
                ))}
              </div>
            )}
            {branding.partners.length > 0 && (
              <div className="mt-6 flex flex-wrap items-center gap-2">
                <span className="me-1 text-xs text-indigo-100/70">{t("شركاؤنا")}</span>
                {branding.partners.map((p) => <PartnerLogo key={p.id ?? p.name} p={p} lang={lang} size="sm" />)}
              </div>
            )}
          </div>
          <DeliveryScene className="float-slow relative z-[1] hidden h-full max-h-[280px] w-full self-end lg:block" />
        </div>
      </section>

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
