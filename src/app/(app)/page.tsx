import type { ReactNode } from "react";
import { getCtx } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getI18n } from "@/lib/i18n";
import { buildModules, type NavItem } from "@/lib/nav";
import { dateInDays, upcomingExpiries } from "@/lib/expiries";
import { unreadCount } from "@/lib/unread";
import { sp1 } from "@/lib/gl";
import { Flash } from "@/components/ui";
import { HomeTabs } from "@/components/fx/Client";
import { Donut, HBars, NeedsYou, Tile, PALETTE } from "@/components/fx/Fx";
import { G, financeTabs } from "@/components/fx/financeTabs";

/** First page after signing in: a tab for every department the person may open, and its screens as tiles with live figures. */
export default async function Home({ searchParams }: PageProps<"/">) {
  const ctx = await getCtx();
  const sp = await searchParams;
  const { t, lang } = await getI18n();
  const supabase = await createClient();
  const canHr = ctx.can("hr", "view"), canFleet = ctx.can("fleet", "view"), canDocs = ctx.can("documents", "view");
  const canFin = ctx.can("finance", "view") && !!ctx.company;
  const want = [...(ctx.has("pr.review") ? ["submitted"] : []), ...(ctx.has("pr.approve") ? ["reviewed"] : []), ...(ctx.has("voucher.issue") ? ["approved"] : [])];
  const [fin, emps, vehs, groups, docs, waiting, unread, expiries] = await Promise.all([
    canFin ? financeTabs(ctx) : null,
    canHr ? supabase.from("employees").select("job_type, status, residency_expiry").neq("status", "terminated").limit(20000) : null,
    canFleet ? supabase.from("vehicles").select("status, current_driver_id").neq("status", "returned").limit(20000) : null,
    ctx.can("operations", "view") ? supabase.from("driver_groups").select("id", { count: "exact", head: true }) : null,
    canDocs ? supabase.from("documents").select("id", { count: "exact", head: true }).lte("expiry_date", dateInDays(30)) : null,
    want.length
      ? supabase.from("payment_requests").select("id", { count: "exact", head: true }).in("status", want).or(ctx.profile.role === "gm" ? "id.not.is.null" : `requested_by.neq.${ctx.profile.id}`)
      : null,
    unreadCount(ctx.profile.id),
    upcomingExpiries(ctx, 30),
  ]);

  const staff = emps?.data ?? [], cars = vehs?.data ?? [], soon = dateInDays(60);
  const drivers = staff.filter((e) => e.job_type === "driver").length;
  const residencies = staff.filter((e) => e.residency_expiry && e.residency_expiry <= soon).length;
  const withDriver = cars.filter((c) => c.current_driver_id).length;
  const num = (v: number) => <bdi className="n">{v.toLocaleString("en-US")}</bdi>;

  /** The live figure of a screen, with the line under its title. The others show their icon. */
  const live: Record<string, { v: number; sub?: string; tone?: string }> = {
    ...(emps && {
      "/employees": { v: staff.length, sub: t("في الخدمة") },
      "/employees?type=driver": { v: drivers, sub: t("في الخدمة") },
      "/employees?view=residency": { v: residencies, sub: t("منتهية أو خلال 60 يوماً"), tone: residencies ? "neg" : "pos" },
    }),
    ...(vehs && { "/vehicles": { v: cars.length, sub: `${withDriver} ${t("مع سائقين")}` } }),
    ...(groups && { "/groups": { v: groups.count ?? 0 } }),
    ...(docs && { "/documents?expiring=1": { v: docs.count ?? 0, sub: t("منتهية أو خلال 30 يوماً"), tone: docs.count ? "neg" : "pos" } }),
    ...(waiting && { "/finance/requests": { v: waiting.count ?? 0, sub: t("في انتظارك"), tone: waiting.count ? "wrn" : "pos" } }),
    "/notifications": { v: unread, sub: t("لم تُقرأ"), tone: unread ? "wrn" : "pos" },
  };
  const tile = (i: NavItem, blue = false) => {
    const f = live[i.href];
    return f
      ? <Tile key={i.href} href={i.href} title={i.label} sub={f.sub} num={num(f.v)} tone={f.tone} />
      : <Tile key={i.href} href={i.href} title={i.label} icon={i.icon} cls={blue ? "blue" : ""} />;
  };

  const modules = buildModules(ctx, t);
  const all = new Map(modules.flatMap((m) => m.sections.flatMap((s) => s.items)).map((i) => [i.href, i]));
  const pick = (hrefs: string[]) => hrefs.flatMap((h) => all.get(h) ?? []).map((i) => tile(i));
  const home = modules.find((m) => m.key === "home")!.sections[0].items.filter((i) => i.href !== "/" && i.href !== "/notifications");

  const kinds = new Map<string, number>();
  for (const e of expiries) kinds.set(e.label, (kinds.get(e.label) ?? 0) + 1);
  const people = [
    ...pick(["/employees", "/employees?type=driver", "/employees?view=residency", "/vehicles", "/finance/requests", "/notifications"]),
    staff.length > 0 && (
      <Tile key="mix" cls="w2" href="/employees" title={t("توزيع العمالة")}>
        <div className="fx-dn-s" style={{ marginBlock: "auto" }}><Donut data={[{ name: t("السائقون"), value: drivers }, { name: t("باقي الموظفين"), value: staff.length - drivers }]} fmt={(n) => n.toLocaleString("en-US")} /></div>
      </Tile>
    ),
    kinds.size > 0 && (
      <Tile key="exp" cls="w2" href={canDocs ? "/documents?expiring=1" : "/employees?view=residency"} title={t("مستندات تنتهي")} sub={t("منتهية أو خلال 30 يوماً")}>
        <div style={{ marginTop: 8 }}><HBars fmt={(n) => String(n)} rows={[...kinds].sort((a, b) => b[1] - a[1]).slice(0, 2).map(([name, v]) => ({ name: t(name), parts: [{ v, color: PALETTE[1] }] }))} /></div>
      </Tile>
    ),
  ];

  const tabs: { key: string; label: string; body: ReactNode }[] = [
    {
      key: "home", label: t("نظرة عامة"),
      body: (
        <>
          <G>{fin?.headline}{people}</G>
          <G title={t("أدوات عامة")}>{home.map((i) => tile(i, i.href === "/dashboard"))}</G>
          {fin && <NeedsYou label={t("تحتاج نظرك")} items={fin.need} />}
        </>
      ),
    },
    ...modules.filter((m) => m.key !== "home").map((m) => ({
      key: m.key, label: m.label,
      body: m.key === "finance" && fin
        ? <HomeTabs sub tabs={fin.tabs} name="fx-home" more={t("كل المجموعات")} />
        : <>{m.sections.map((s) => <G key={s.title} title={s.title}>{s.items.map((i) => tile(i))}</G>)}</>,
    })),
  ];
  // finance comes right after the overview
  tabs.sort((a, b) => rank(a.key) - rank(b.key));

  return (
    <div className="fx" lang={lang}>
      <h1 className="sr-only">{t("الرئيسية")}</h1>
      <HomeTabs key={sp1(sp, "g")} tabs={tabs} name="fx-space" more={t("كل المجموعات")} start={sp1(sp, "g") || undefined}
        note={sp.denied && <div className="mt-4"><Flash error={t("لا تملك صلاحية لفتح تلك الصفحة.")} /></div>} />
    </div>
  );
}

const rank = (k: string) => ["home", "finance"].indexOf(k) + 1 || 3;
