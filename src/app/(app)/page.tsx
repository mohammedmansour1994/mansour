import type { ReactNode } from "react";
import { createClient } from "@/lib/supabase/server";
import { getCtx } from "@/lib/auth";
import { getI18n } from "@/lib/i18n";
import { upcomingExpiries } from "@/lib/expiries";
import { accLabel, accountTotals, lastMonths, loadGl, naturalBalance, rolledBalance, sumType, todayIso } from "@/lib/gl";
import { EMP_STATUS_LABELS, VEHICLE_STATUS_LABELS } from "@/lib/labels";
import { CHART_COLORS, MODULE_THEME, type ModuleKey } from "@/lib/theme";
import { Card, Flash, Kpi } from "@/components/ui";
import { DataTable } from "@/components/DataTable";
import { Icon, Icon3D } from "@/components/Icon";
import { Dots } from "@/components/Illustrations";
import { Hero3D } from "@/components/Art3D";
import { PartnerLogo } from "@/components/PartnerLogo";
import { buildModules } from "@/lib/nav";
import { unreadCount } from "@/lib/unread";
import { getBranding } from "@/lib/branding";
import Link from "next/link";
import { CashFlowChart, Donut, PerfChart, RefDonut, RefSpark } from "@/components/Charts";

export default async function Dashboard({ searchParams }: PageProps<"/">) {
  const ctx = await getCtx();
  const sp = await searchParams;
  const { t, lang, locale, money } = await getI18n();
  const supabase = await createClient();
  const canHr = ctx.can("hr", "view");
  const canFleet = ctx.can("fleet", "view");
  const canOps = ctx.can("operations", "view");
  const canFin = ctx.can("finance", "view");
  const months = lastMonths(12);

  type Emp = { job_type: string; status: string; group_id: string | null; talabat_account: string | null; keeta_account: string | null };
  // One chart of accounts load shared by both finance blocks, fetched alongside the totals.
  const glP = canFin ? loadGl(supabase) : null;
  // Requests waiting for this person, started now so they load alongside everything else.
  const canApprove = ctx.has("pr.review") || ctx.has("pr.approve") || ctx.has("voucher.issue");
  const wantStatus = [...(ctx.has("pr.review") ? ["submitted"] : []), ...(ctx.has("pr.approve") ? ["reviewed"] : []), ...(ctx.has("voucher.issue") ? ["approved"] : [])];
  const apprP = canApprove
    ? supabase
        .from("payment_requests")
        .select("id, req_no, amount, description, status, requested_by, created_at")
        .in("status", wantStatus)
        .neq("requested_by", ctx.profile.id)
        .order("created_at", { ascending: false })
        .limit(5)
    : null;
  const agingP = canFin
    ? supabase.from("payment_requests").select("amount, request_date").in("status", ["submitted", "reviewed", "approved"]).limit(5000)
    : null;
  const [unread, branding, emps, vehs, groups, expiries, finData, platGroups, position] = await Promise.all([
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
          // the account directly under the top of the tree: used to group expenses and revenue
          const group = (id: string) => {
            let a = gl.byId.get(id);
            while (a?.parent_id && gl.byId.get(a.parent_id)?.parent_id) a = gl.byId.get(a.parent_id);
            return a;
          };
          const byGroup = (type: "expense" | "revenue") => {
            const m = new Map<string, number>();
            for (const x of tots)
              for (const [id, v] of x) {
                const acc = gl.byId.get(id);
                if (acc?.type !== type) continue;
                const g = group(id);
                const k = g ? accLabel(g, lang) : "—";
                m.set(k, (m.get(k) ?? 0) + naturalBalance(type, v.debit, v.credit));
              }
            return [...m.entries()].map(([name, value]) => ({ name, value: Math.round(value) })).filter((d) => d.value > 0).sort((a, b) => b.value - a.value);
          };
          const cashIds = new Set(gl.all.filter((a) => a.is_cash).map((a) => a.id));
          const assetIds = new Set(gl.all.filter((a) => a.type === "asset").map((a) => a.id));
          return {
            series: tots.map((x, i) => {
              const r = sumType(gl, x, "revenue");
              const e = sumType(gl, x, "expense");
              let cashNet = 0;
              let assetNet = 0;
              for (const [id, v] of x) {
                if (cashIds.has(id)) cashNet += v.debit - v.credit;
                if (assetIds.has(id)) assetNet += v.debit - v.credit;
              }
              return {
                label: new Date(months[i].year, months[i].month - 1, 1).toLocaleDateString(locale, { month: "short" }),
                revenue: Math.round(r),
                expense: Math.round(e),
                profit: Math.round(r - e),
                cash: Math.round(cashNet),
                asset: Math.round(assetNet),
              };
            }),
            expCats: byGroup("expense"),
            revUnits: byGroup("revenue"),
          };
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
            .map((a) => ({ id: a.id, code: a.code, label: accLabel(a, lang), value: rolledBalance(gl, tot, a) }));
          return {
            cash,
            cashTotal: cash.reduce((x, r) => x + r.value, 0),
            rows,
            liabilities: sumType(gl, tot, "liability"),
            assets: sumType(gl, tot, "asset"),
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
  const fin = finData?.series ?? null;
  const openReqs = ((agingP ? (await agingP).data : null) ?? []) as { amount: number; request_date: string }[];
  const ageDays = (d: string) => Math.floor((new Date().getTime() - Date.parse(d)) / 86400000);
  const aging = [
    { l: t("0 – 30 يوم"), v: openReqs.filter((r) => ageDays(r.request_date) <= 30).reduce((x, r) => x + Number(r.amount), 0) },
    { l: t("31 – 60 يوم"), v: openReqs.filter((r) => ageDays(r.request_date) > 30 && ageDays(r.request_date) <= 60).reduce((x, r) => x + Number(r.amount), 0) },
    { l: t("أكثر من 60 يوم"), v: openReqs.filter((r) => ageDays(r.request_date) > 60).reduce((x, r) => x + Number(r.amount), 0) },
  ];
  const agingTotal = aging.reduce((x, a) => x + a.v, 0);
  const last6 = fin?.slice(-6) ?? [];
  const receivable = (position?.rows ?? []).filter((r) => ["1131", "1132"].some((c) => r.code === c)).reduce((x, r) => x + r.value, 0);
  // cash balance at the end of each of the last 6 months, worked back from today's balance
  const cashRun = (() => {
    if (!position || !fin) return undefined;
    const out: number[] = [];
    let bal = position.cashTotal;
    for (let i = fin.length - 1; i >= fin.length - 6 && i >= 0; i--) {
      out.unshift(bal);
      bal -= fin[i].cash;
    }
    return out;
  })();
  const thisMonth = fin?.[fin.length - 1];
  const approvals = ((apprP ? (await apprP).data : null) ?? []) as { id: string; req_no: string | null; amount: number; description: string | null; status: string; created_at: string }[];
  // This month so far, projected to a full month, against last month.
  const nowD = new Date();
  const monthShare = nowD.getDate() / new Date(nowD.getFullYear(), nowD.getMonth() + 1, 0).getDate();
  const pct = (series: number[], lowerIsBetter = false) => {
    if (series.length < 2) return undefined;
    const prev = series[series.length - 2];
    const cur = series[series.length - 1] / Math.max(monthShare, 0.1);
    if (!prev) return undefined;
    const d = ((cur - prev) / Math.abs(prev)) * 100;
    if (!Number.isFinite(d)) return undefined;
    return { text: `${Math.abs(d).toFixed(1)}% ${t("عن الشهر الماضي")}`, up: d >= 0, good: lowerIsBetter ? d <= 0 : d >= 0 };
  };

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
  const kw = new Date(new Date().getTime() + 3 * 3600000);
  const kwTime = kw.toLocaleTimeString(locale, { hour: "numeric", minute: "2-digit", timeZone: "UTC" });

  const all = buildModules(ctx, t);
  const homeItems = all.find((m) => m.key === "home")?.sections.flatMap((x) => x.items) ?? [];
  const apps: { key: string; href: string; label: string; desc: string; icon: string; badge?: number }[] = [
    ...all.filter((m) => m.key !== "home").map((m) => ({ key: m.key, href: m.sections[0].items[0].href, label: m.label, desc: m.desc, icon: m.icon })),
    ...homeItems
      .filter((i) => i.href !== "/")
      .map((i) => ({ key: "home", href: i.href, label: i.label, desc: i.href === "/notifications" ? t("طلبات بانتظارك وتنبيهات") : i.href === "/ai" ? t("موارد بشرية، تقنية، حسابات، مالية وتشغيل") : i.href === "/ai/meeting" ? t("اجتماع مع الموظفين الأذكياء ومحضر بالمهام") : i.href === "/import" ? t("رفع ملفات الموظفين والسيارات") : i.href === "/settings" ? t("اللغة والمظهر والشعارات والتنبيهات") : t("ابحث في كل النظام"), icon: i.icon, badge: i.href === "/notifications" ? unread : undefined })),
  ];
  const today = new Date().toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long", year: "numeric" });

  // balance at the end of each of the last 6 months, worked back from today's balance
  const runBack = (now: number, key: "cash" | "asset") => {
    if (!fin) return undefined;
    const out: number[] = [];
    let bal = now;
    for (let i = fin.length - 1; i >= fin.length - 6 && i >= 0; i--) {
      out.unshift(bal);
      bal -= fin[i][key];
    }
    return out;
  };
  const assetRun = position ? runBack(position.assets, "asset") : undefined;
  const stepPct = (run?: number[]) => {
    if (!run || run.length < 2 || !run[run.length - 2]) return undefined;
    const d = ((run[run.length - 1] - run[run.length - 2]) / Math.abs(run[run.length - 2])) * 100;
    return Number.isFinite(d) ? { text: `${Math.abs(d).toFixed(1)}%`, up: d >= 0 } : undefined;
  };
  const compact = (v: number) => new Intl.NumberFormat(locale, { notation: "compact", maximumFractionDigits: 1 }).format(v);
  const kd = t("د.ك");
  const short = (d?: { text: string; up: boolean; good?: boolean }) => (d ? { ...d, text: d.text.split(" ")[0] } : undefined);
  const expTop = finData ? finData.expCats.slice(0, 3) : [];
  const expRest = finData ? finData.expCats.slice(3).reduce((x, d) => x + d.value, 0) : 0;
  const expData = [...expTop, ...(expRest > 0 ? [{ name: t("أخرى"), value: expRest }] : [])];
  const cash6 = last6.reduce((x, m) => x + m.cash, 0);
  const prev6 = fin ? fin.slice(-12, -6).reduce((x, m) => x + m.cash, 0) : 0;
  const cashTrend = prev6 ? ((cash6 - prev6) / Math.abs(prev6)) * 100 : undefined;
  const dt = (d: string) => new Date(d).toLocaleString(locale, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
  const pill = (label: string) => (
    <span className="pill-select">{label} <Icon name="down" className="h-4 w-4" /></span>
  );
  const head = (icon: string, title: string, extra?: ReactNode) => (
    <div className="mb-3 flex items-center justify-between gap-2">
      <h2 className="flex items-center gap-2.5 text-[17px] font-extrabold text-[var(--navy)]">
        <Icon name={icon} className="h-6 w-6 text-[#1a73e8]" strokeWidth={2.2} /> {title}
      </h2>
      {extra}
    </div>
  );
  const viewAll = (href: string) => (
    <Link href={href} className="inline-flex items-center gap-1 text-[14px] font-bold text-[#1a73e8] hover:underline">
      {t("عرض الكل")} <Icon name={lang === "ar" ? "left" : "right"} className="h-4 w-4" strokeWidth={2.4} />
    </Link>
  );
  const kpis = fin && thisMonth ? [
    ...(position ? [{ k: "assets", label: t("إجمالي الأصول"), value: position.assets, icon: "database", c1: "#3b9bff", c2: "#0d5fd6", bg: "#e3efff", spark: assetRun, delta: stepPct(assetRun), href: "/finance/balance-sheet" }] : []),
    { k: "exp", label: t("إجمالي المصروفات"), value: thisMonth.expense, icon: "wallet", c1: "#fb923c", c2: "#ea580c", bg: "#e6f0ff", spark: last6.map((m) => m.expense), delta: short(pct(fin.map((m) => m.expense), true)), href: "/finance/income-statement", line: "#22c55e" },
    { k: "profit", label: t("صافي الربح"), value: thisMonth.profit, icon: "perf", c1: "#a78bfa", c2: "#7c3aed", bg: "#ecebff", spark: last6.map((m) => m.profit), delta: short(pct(fin.map((m) => m.profit))), href: "/finance/income-statement", line: "#8b5cf6" },
    ...(position ? [{ k: "cash", label: t("الرصيد النقدي"), value: position.cashTotal, icon: "cash", c1: "#34d3a6", c2: "#0f9d77", bg: "#e2f8f1", spark: cashRun, delta: stepPct(cashRun), href: "/finance/reports/cash-flow", line: "#14b8a6" }] : []),
  ] : [];

  return (
    <div>
      {/* Welcome banner with the 3D city scene */}
      <section className="hero-3d rise relative mb-6 overflow-hidden rounded-[30px] px-6 pb-4 pt-7 text-white md:px-10 md:pt-10 lg:min-h-[330px]">
        <div aria-hidden className="hero-photo pointer-events-none absolute inset-0" />
        <div aria-hidden className="ph-grid pointer-events-none absolute inset-0" />
        <div aria-hidden className="pointer-events-none absolute -top-24 start-1/3 h-72 w-72 rounded-full bg-sky-400/25 blur-3xl" />
        <div className="relative grid items-center gap-2 lg:grid-cols-[1fr_minmax(0,560px)]">
          <div className="pb-4 lg:pb-10">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-3.5 py-1.5 text-[12.5px] font-semibold text-sky-100 backdrop-blur">
              <Icon name="sparkle" className="h-4 w-4 text-amber-300" /> {ctx.company ? (lang === "en" ? ctx.company.name_en || ctx.company.name : ctx.company.name) : t("نظام شركة منصور")}
            </span>
            <h1 className="mt-4 text-[30px] font-black leading-[1.15] tracking-tight drop-shadow-[0_4px_14px_rgb(0_0_0/0.3)] md:text-[44px]">{t("أهلاً")}{name ? `، ${name}` : ""}!</h1>
            <p className="mt-2 max-w-xl text-[15px] font-medium text-blue-100/90 md:text-[17px]">{t("هذه نظرة عامة على وضعك المالي اليوم.")}</p>
            <div className="mt-5 flex flex-wrap items-center gap-2.5 text-[13.5px] font-semibold">
              <span className="inline-flex items-center gap-2 rounded-2xl border border-white/20 bg-white/10 px-3.5 py-2 backdrop-blur">
                <Icon name="calendar" className="h-[18px] w-[18px] text-sky-200" />
                <span className="num">{today}</span>
              </span>
              <span className="inline-flex items-center gap-2 rounded-2xl border border-white/20 bg-white/10 px-3.5 py-2 backdrop-blur">
                <Icon name="clock" className="h-[18px] w-[18px] text-amber-200" />
                <span className="num">{t("توقيت الكويت")}: {kwTime}</span>
              </span>
            </div>
          </div>
          <Hero3D className="-mb-2 w-full max-w-[560px] justify-self-center lg:-my-6" />
        </div>
      </section>

      {kpis.length > 0 && (
        <div className="mb-5 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {kpis.map((x) => {
            const good = x.delta ? ("good" in x.delta && x.delta.good !== undefined ? x.delta.good : x.delta.up) : true;
            return (
              <Link key={x.k} href={x.href} className="ref-card relative block overflow-hidden px-5 pb-3 pt-5 transition hover:-translate-y-0.5">
                <div className="flex items-center gap-4">
                  <Icon3D name={x.icon} c1={x.c1} c2={x.c2} size={56} />
                  <div className="min-w-0">
                    <div className="text-[15px] font-semibold text-[var(--navy)]">{x.label}</div>
                    <div className={`num mt-0.5 whitespace-nowrap text-[28px] font-black leading-tight tracking-tight ${x.value < 0 ? "text-coral" : "text-[var(--navy)]"}`}>
                      {compact(x.value)} <span className="text-[17px] font-extrabold">{kd}</span>
                    </div>
                  </div>
                </div>
                <div className="relative mt-1 flex items-end justify-between gap-2">
                  {x.delta ? (
                    <span className={`num inline-flex shrink-0 items-center gap-1 pb-1.5 text-[15px] font-extrabold ${good ? "text-emerald-600" : "text-rose-600"}`}>
                      <span aria-hidden>{x.delta.up ? "▲" : "▼"}</span>{x.delta.up ? "+" : "-"}{x.delta.text}
                    </span>
                  ) : <span />}
                  {x.spark && x.spark.length > 1 && <RefSpark values={x.spark} color={x.line ?? "#1a73e8"} />}
                </div>
              </Link>
            );
          })}
        </div>
      )}

      {/* Financial performance, expenses by category, top revenue sources */}
      {finData && fin && (
        <div className="mb-5 grid grid-cols-1 gap-4 xl:grid-cols-[1.5fr_1.05fr_0.95fr]">
          <section className="ref-card p-5">
            {head("perf", t("الأداء المالي"), pill(t("آخر 12 شهراً")))}
            <PerfChart data={fin} locale={locale} labels={{ revenue: t("الإيرادات"), expense: t("المصروفات"), profit: t("الربح") }} />
          </section>
          <section className="ref-card p-5">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="text-[17px] font-extrabold text-[var(--navy)]">{t("المصروفات حسب البند")}</h2>
              {pill(t("هذه السنة"))}
            </div>
            {expData.length ? (
              <RefDonut data={expData} locale={locale} unit={kd} colors={["#1a73e8", "#f5a524", "#22c55e", "#8b5cf6"]} />
            ) : <p className="py-10 text-center text-sm text-slate-400">{t("لا توجد مصروفات بعد.")}</p>}
          </section>
          <section className="ref-card p-5">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="text-[17px] font-extrabold text-[var(--navy)]">{t("أكبر وحدات الأعمال")}</h2>
              {pill(t("هذه السنة"))}
            </div>
            {finData.revUnits.length ? (
              <ul className="space-y-5 pt-4">
                {finData.revUnits.slice(0, 4).map((u, i) => (
                  <li key={u.name} className="grid grid-cols-[minmax(0,110px)_1fr] items-center gap-3">
                    <span className="truncate text-[14px] text-[var(--navy)]">{u.name}</span>
                    <span className="flex items-center gap-2 border-s border-slate-200 ps-0">
                      <span className="h-6" style={{ width: `${Math.max(8, (u.value / finData.revUnits[0].value) * 72)}%`, background: ["#1660d6", "#1a6ae0", "#1f7aef", "#56a6f5"][i] }} />
                      <span className="num whitespace-nowrap text-[14px] font-bold text-[var(--navy)]">{compact(u.value)}</span>
                    </span>
                  </li>
                ))}
              </ul>
            ) : <p className="py-10 text-center text-sm text-slate-400">{t("لا توجد إيرادات بعد.")}</p>}
          </section>
        </div>
      )}

      {/* Accounts overview, cash flow trend, my approvals */}
      {(position || fin || canApprove) && (
        <div className="mb-6 grid grid-cols-1 gap-4 xl:grid-cols-[1.45fr_0.95fr_1.1fr]">
          {position ? (
            <section className="ref-card p-5">
              {head("trial", t("نظرة على الحسابات"), viewAll("/finance"))}
              <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                {[
                  { l: t("الذمم المدينة"), v: `${compact(receivable)} ${kd}`, icon: "receivable", c: "#1a73e8" },
                  { l: t("الحسابات الدائنة"), v: `${compact(position.liabilities)} ${kd}`, icon: "payable", c: "#8b5cf6" },
                  { l: t("رصيد البنوك"), v: `${compact(position.cashTotal)} ${kd}`, icon: "bank", c: "#0d4fb8" },
                ].map((x) => (
                  <div key={x.l} className="rounded-xl border border-[var(--hair)] bg-white p-3 shadow-[0_2px_8px_-4px_rgb(15_53_118/0.15)]">
                    <div className="flex items-center gap-2 text-[13px] font-semibold leading-tight text-[var(--navy)]">
                      <Icon3D name={x.icon} c1={x.c + "aa"} c2={x.c} size={34} />
                      <span style={{ color: "var(--navy)" }}>{x.l}</span>
                    </div>
                    <div className="num mt-2.5 whitespace-nowrap text-[17px] font-black text-[var(--navy)]">{x.v}</div>
                  </div>
                ))}
                <div className="rounded-xl border border-[var(--hair)] bg-white p-3 shadow-[0_2px_8px_-4px_rgb(15_53_118/0.15)]">
                  <div className="text-[13px] font-semibold leading-tight text-[var(--navy)]">{t("طلبات صرف مفتوحة")}</div>
                  <div className="mt-1.5 flex items-center gap-2">
                    <span className="grid h-7 w-7 place-items-center rounded-full bg-[#f5a524] text-white"><Icon name="clock" className="h-4 w-4" strokeWidth={2.4} /></span>
                    <span className="num text-[22px] font-black text-[var(--navy)]">{openReqs.length}</span>
                  </div>
                  <div className="num mt-0.5 text-[12px] font-semibold text-slate-600">{compact(agingTotal)} {kd}</div>
                </div>
              </div>
              <h3 className="mb-2 mt-4 text-[15px] font-extrabold text-[var(--navy)]">{t("ملخص الأعمار")}</h3>
              <ul className="space-y-2.5 text-[14px]">
                {aging.map((a, i) => (
                  <li key={a.l} className="grid grid-cols-[100px_1fr_44px] items-center gap-3">
                    <span className="text-[var(--navy)]">{a.l}</span>
                    <span className="h-3 rounded-full bg-[var(--track)]">
                      <span className="block h-3 rounded-full" style={{ width: `${agingTotal ? (a.v / agingTotal) * 100 : 0}%`, background: ["#1a73e8", "#4ea1f5", "#f5a524"][i] }} />
                    </span>
                    <span className="num text-end font-semibold text-[var(--navy)]">{agingTotal ? Math.round((a.v / agingTotal) * 100) : 0}%</span>
                  </li>
                ))}
              </ul>
            </section>
          ) : <div className="hidden xl:block" />}
          {fin ? (
            <section className="ref-card p-5">
              {head("trend", t("اتجاه التدفق النقدي"), pill(t("هذه السنة")))}
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="num text-[26px] font-black leading-tight text-[var(--navy)]">{compact(cash6)} {kd}</div>
                  <div className="text-[14px] text-[var(--navy)]">{t("صافي التدفق النقدي")}</div>
                </div>
                {cashTrend !== undefined && Number.isFinite(cashTrend) && (
                  <span className={`num pt-1 text-[20px] font-black ${cashTrend >= 0 ? "text-emerald-600" : "text-rose-600"}`}>
                    {cashTrend >= 0 ? "▲ +" : "▼ -"}{Math.abs(cashTrend).toFixed(1)}%
                  </span>
                )}
              </div>
              <CashFlowChart data={last6.map((m) => ({ label: m.label, value: m.cash }))} locale={locale} />
            </section>
          ) : <div className="hidden xl:block" />}
          {canApprove && (
            <section className="ref-card p-5">
              {head("check", t("موافقاتي"), viewAll("/finance/requests"))}
              {approvals.length === 0 ? (
                <p className="py-8 text-center text-sm text-slate-400">{t("لا توجد طلبات بانتظارك.")}</p>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {approvals.slice(0, 3).map((r, i) => (
                    <li key={r.id}>
                      <Link href={`/finance/requests/${r.id}`} className="flex items-center gap-3 py-3 hover:opacity-80">
                        <Icon3D name={["cart", "documents", "employees"][i % 3]} c1={["#a78bfa", "#4ade80", "#fbbf24"][i % 3]} c2={["#7c3aed", "#16a34a", "#d97706"][i % 3]} size={46} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[14px] font-bold text-[var(--navy)]">{t("طلب صرف")} #{r.req_no ?? ""}</span>
                          <span className="num block truncate text-[13px] text-[var(--navy)]/80">{money(Number(r.amount))} - {dt(r.created_at)}</span>
                        </span>
                        <span className="rounded-full bg-[#e3f0ff] px-3.5 py-1.5 text-[13px] font-bold text-[#1a73e8]">{t("بانتظار")}</span>
                        <Icon name={lang === "ar" ? "left" : "right"} className="h-5 w-5 shrink-0 text-[var(--navy)]" strokeWidth={2.2} />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}
        </div>
      )}

      {/* Phones and tablets have no side menu on screen: keep the sections and the company summary below */}
      <div className="lg:hidden">
      {/* App launcher: every section the person may open, like apps on a phone */}
      <section className="rise card relative mb-6 overflow-hidden p-5 md:p-8">
                <div className="relative mb-6 flex items-end justify-between gap-3">
          <div>
            <h2 className="text-[20px] font-extrabold text-slate-900 md:text-[22px]">{t("أقسام النظام")}</h2>
            <p className="text-sm text-slate-500">{t("اختر القسم للدخول إليه")}</p>
          </div>
          <span className="rounded-full bg-gold/15 px-3 py-1 text-xs font-semibold text-amber-700">{apps.length} {t("قسم")}</span>
        </div>
        <div className="stagger relative grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {apps.map((m) => {
            const key = (m.href === "/import" ? "finance" : m.href === "/settings" ? "admin" : m.key in MODULE_THEME ? m.key : "home") as ModuleKey;
            const th = MODULE_THEME[key];
            return (
              <Link
                key={m.key + m.href}
                href={m.href}
                className="group relative flex min-h-[104px] flex-col justify-between rounded-xl p-4 text-white transition hover:brightness-110 active:scale-[.98] md:min-h-[118px]"
                style={{ background: th.grad[1] }}
              >
                <span className="flex items-start justify-between gap-2">
                  <Icon name={m.icon} className="h-7 w-7 md:h-8 md:w-8" />
                  {m.badge ? (
                    <span className="grid h-6 min-w-6 place-items-center rounded-full bg-white px-1.5 text-[11px] font-extrabold" style={{ color: th.grad[1] }}>{m.badge > 99 ? "99+" : m.badge}</span>
                  ) : null}
                </span>
                <span>
                  <span className="block text-[15px] font-bold leading-tight md:text-[16px]">{m.label}</span>
                  <span className="mt-0.5 hidden text-[11.5px] leading-snug text-white/80 md:block">{m.desc}</span>
                </span>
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
                style={{ background: "linear-gradient(150deg, #0a2350 0%, #0f3576 60%, #1450a8 120%)" }}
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

      <Flash error={sp.denied ? t("لا تملك صلاحية لفتح تلك الصفحة.") : undefined} />

      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-3 xl:grid-cols-6">
        {canHr && <Kpi module="hr" icon="employees" label={t("سائقون نشطون")} value={activeDrivers} href="/employees?type=driver" />}
        {canHr && <Kpi module="hr" icon="users" label={t("مشرفون وإداريون")} value={staff} href="/employees" />}
        {canOps && <Kpi module="operations" icon="groups" label={t("مجموعات")} value={groups.count ?? 0} href="/groups" />}
        {canFleet && <Kpi module="fleet" icon="vehicles" label={t("سيارات تعمل")} value={activeV.length} href="/vehicles" />}
        {canFleet && <Kpi module="fleet" icon="bad" label={t("سيارات بدون سائق")} value={noDriver} negative={noDriver > 0} href="/vehicles" />}
        <Kpi module="documents" icon="bell" label={t("تنبيهات الانتهاء")} value={expiries.length} negative={expired > 0} href="/documents?expiring=1" />
      </div>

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
    </div>
  );
}
