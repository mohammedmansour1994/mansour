import type { ReactNode } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getCtx } from "@/lib/auth";
import { getI18n } from "@/lib/i18n";
import { upcomingExpiries } from "@/lib/expiries";
import { financeFigures, monthEnd, periodKey, type PeriodKey } from "@/lib/dashboard";
import { VEHICLE_STATUS_LABELS } from "@/lib/labels";
import { Flash } from "@/components/ui";
import { Icon } from "@/components/Icon";
import { DashGrid, type Tile } from "@/components/DashGrid";

type Emp = { job_type: string; status: string; group_id: string | null; talabat_account: string | null; keeta_account: string | null };
const PERIODS: [PeriodKey, string][] = [["month", "هذا الشهر"], ["quarter", "هذا الربع"], ["year", "من أول السنة"]];

/** Executive dashboard: the approved design, with the open company's real figures. A person only gets the tiles their role allows. */
export default async function Dashboard({ searchParams }: PageProps<"/dashboard">) {
  const ctx = await getCtx();
  const sp = await searchParams;
  const { t, lang, locale } = await getI18n();
  const supabase = await createClient();
  const canHr = ctx.can("hr", "view"), canFleet = ctx.can("fleet", "view"), canOps = ctx.can("operations", "view");
  const canFin = ctx.can("finance", "view") && !!ctx.company;
  const period = periodKey(sp.period);
  const wantStatus = [...(ctx.has("pr.review") ? ["submitted"] : []), ...(ctx.has("pr.approve") ? ["reviewed"] : []), ...(ctx.has("voucher.issue") ? ["approved"] : [])];

  const [fin, emps, vehs, expiries, groups, requests] = await Promise.all([
    canFin ? financeFigures(supabase, ctx.company!.id, period, lang) : null,
    canHr ? supabase.from("employees").select("job_type, status, group_id, talabat_account, keeta_account").limit(20000).returns<Emp[]>() : null,
    canFleet ? supabase.from("vehicles").select("status, current_driver_id").limit(20000) : null,
    upcomingExpiries(ctx, 30),
    canHr || canOps ? supabase.from("driver_groups").select("id, platform").limit(5000) : null,
    wantStatus.length
      ? supabase.from("payment_requests").select("id", { count: "exact", head: true }).in("status", wantStatus).or(ctx.profile.role === "gm" ? "id.not.is.null" : `requested_by.neq.${ctx.profile.id}`)
      : null,
  ]);

  // names for the parties and drivers shown on the tiles
  const topOf = (rows: { party_id: string; ledger: number }[]) => [...rows].map((r) => ({ id: r.party_id, value: Number(r.ledger) })).filter((r) => r.value > 0).sort((a, b) => b.value - a.value).slice(0, 5);
  const customers = topOf(fin?.ar.rows ?? []), suppliers = topOf(fin?.ap.rows ?? []);
  const drv = fin?.drivers ?? [];
  const half = Math.min(3, Math.floor(drv.length / 2));
  const low = drv.slice(0, half), high = half ? drv.slice(-half).reverse() : [];
  const partyIds = [...customers, ...suppliers].map((x) => x.id), empIds = [...low, ...high].map((x) => x.id);
  const [parties, drivers] = await Promise.all([
    partyIds.length ? supabase.from("parties").select("id, name, name_en").in("id", partyIds) : null,
    empIds.length ? supabase.from("employees").select("id, full_name_ar, full_name_en").in("id", empIds) : null,
  ]);
  const names = new Map<string, string>([
    ...(parties?.data ?? []).map((p) => [p.id, lang === "en" ? p.name_en || p.name : p.name] as [string, string]),
    ...(drivers?.data ?? []).map((e) => [e.id, lang === "en" ? e.full_name_en || e.full_name_ar : e.full_name_ar] as [string, string]),
  ]);

  // ---------- small drawing helpers ----------
  const num = (v: number, d = 0) => v.toLocaleString("en-US", { maximumFractionDigits: d });
  const kd = t("د.ك");
  const full = (v: number) => `${num(v, 3)} ${kd}`;
  /** Short figure: 40.6K; the exact amount shows on hover. */
  const K = (v: number) => (
    <bdi dir="ltr" title={full(v)}>{Math.abs(v) >= 1e6 ? <>{num(v / 1e6, 2)}<small>M</small></> : Math.abs(v) >= 1000 ? <>{num(v / 1000, 1)}<small>K</small></> : num(v)}</bdi>
  );
  const month = (y: number, m: number, style: "short" | "long" = "short") => new Date(y, m - 1, 1).toLocaleDateString(locale, { month: style });
  const day = (iso: string) => new Date(iso + "T00:00:00").toLocaleDateString(locale, { day: "numeric", month: "short" });
  const none = (text: string) => <p className="tl-none">{text}</p>;
  /** An axis step so that `n` steps cover the largest value. */
  const step = (top: number, n: number) => { const x = Math.max(top, 1) / n, p = 10 ** Math.floor(Math.log10(x)); return ([1, 2, 2.5, 5, 10].find((k) => k * p >= x) ?? 10) * p; };
  const reconcile = (docs: number, book: number, a: string): ReactNode => {
    const diff = Math.round((docs - book) * 1000) / 1000;
    return (
      <>
        <div className={`rc-t ${diff ? "neg" : "pos"}`}>{diff ? <>{t("الفرق")} {K(Math.abs(diff))}</> : t("مطابق")}</div>
        <div className="tags"><b>{K(docs)}</b><b>{K(book)}</b></div>
        <div className="two-l"><span>{a}</span><span>{t("الأستاذ")}</span></div>
      </>
    );
  };
  const bars = (rows: { id: string; name: string; value: number; href: string; mark?: number; over?: boolean; note?: ReactNode }[]) => {
    const mx = Math.max(...rows.flatMap((r) => [r.value, r.mark ?? 0]), 1);
    return (
      <div className="hb">
        {rows.map((r) => (
          <Link key={r.id} href={r.href}>
            <span className="truncate">{r.name}</span>
            <span className="hb-t"><i className={r.over ? "or" : ""} style={{ width: `${Math.max(1, (r.value / mx) * 100)}%` }} />{!!r.mark && <u style={{ insetInlineStart: `${(r.mark / mx) * 100}%` }} title={`${t("الموازنة")}: ${full(r.mark)}`} />}</span>
            <b title={full(r.value)}>{num(r.value)}</b>
          </Link>
        ))}
      </div>
    );
  };
  const pct = (now: number, was: number | undefined, goodUp: boolean) => {
    if (!was) return null;
    const p = ((now - was) / Math.abs(was)) * 100;
    if (!Number.isFinite(p)) return null;
    return <span className={`upd ${p >= 0 === goodUp ? "pos" : "neg"}`} title={t("مقارنة بالفترة السابقة")}><bdi dir="ltr">{num(Math.abs(p))}%</bdi><Icon name={p >= 0 ? "up" : "dn"} className="h-4 w-4" strokeWidth={2.6} /></span>;
  };

  const tiles: Tile[] = [];
  const add = (key: string, page: number, w: Tile["w"], title: string, href: string, body: ReactNode, h: Tile["h"] = 1) => tiles.push({ key, page, w, h, title: t(title), href, body });

  if (fin) {
    const end = monthEnd(), is = `/finance/income-statement?from=${fin.from}&to=${fin.to}`, jr = `/finance/journal?from=${fin.from}&to=${fin.to}`;
    // ---- page 1, tile for tile after the approved picture
    add("close", 0, 1, "إقفال الشهر", "/finance/periods", (
      <div className="ctr"><span className="lnk">{t("الدفتر الرئيسي")}</span>
        <div className="cal"><b>{end.left ? t("باقي") : t("اليوم")}</b><strong>{end.left || new Date().getDate()}</strong><small>{day(end.date)}</small></div>
      </div>
    ));
    const inc: [string, number, string][] = [["الإيرادات", fin.revenue, "b"], ["المصروفات", fin.expense, "r"], ["صافي الربح", fin.profit, fin.profit < 0 ? "r" : "g"]];
    const s3 = step(Math.max(...inc.map((x) => Math.abs(x[1]))), 3);
    add("income", 0, 2, "الدخل", is, (
      <>
        <div className="inc3">{inc.map(([l, v, c]) => <Link key={l} href={is}><span>{t(l)}</span><b className={c === "b" ? "blu" : c === "r" ? "neg" : "pos"}>{K(v)}</b></Link>)}</div>
        <div className="ich"><div className="y">{[3, 2, 1, 0].map((i) => <span key={i}>{num((i * s3) / 1000, 2)}K</span>)}</div>
          <div className="plot">{inc.map(([l, v, c]) => <div key={l} title={`${t(l)}: ${full(v)}`}><i className={c} style={{ height: `${Math.max(1, (Math.abs(v) / (3 * s3)) * 100)}%` }} /><span>{t(l)}</span></div>)}</div>
        </div>
      </>
    ));
    add("subs", 0, 1, "الدفاتر المفتوحة", "/finance/accounts", (
      <div className="subs">{([["/finance/journal", "journal", "القيود"], ["/finance/customers", "receivable", "العملاء"], ["/finance/suppliers", "payable", "الموردون"], ["/finance/reports", "", "المزيد"]] as const).map(([h, i, l]) => <Link key={h} href={h}>{i && <Icon name={i} strokeWidth={1.3} />}<span>{t(l)}</span></Link>)}</div>
    ));
    add("recAR", 0, 1, "مطابقة العملاء", "/finance/reports/aging", reconcile(fin.ar.open, fin.ar.ledger, t("الفواتير")));
    add("recAP", 0, 1, "مطابقة الموردين", "/finance/reports/aging?dir=purchase", reconcile(fin.ap.open, fin.ap.ledger, t("الفواتير")));
    const oi = fin.openInvoices;
    const rows: [string, number, number, string][] = oi.total.count
      ? [["متأخرة", oi.late.amount, oi.late.count, "or"], ["مسددة جزئياً", oi.part.amount, oi.part.count, "ye"], ["لم تستحق", oi.later.amount, oi.later.count, "bl"]]
      : [["مُرحَّلة", fin.entries.posted, fin.entries.posted, "bl"], ["مسودة", fin.entries.draft, fin.entries.draft, "ye"], ["لم تُرحَّل بعد", fin.entries.waiting, fin.entries.waiting, "or"]];
    const s2 = step(Math.max(...rows.map((r) => r[1])), 2);
    const lead = oi.total.count ? { v: K(oi.total.amount), n: oi.late.count, l: t("فاتورة متأخرة") } : { v: num(fin.entries.posted + fin.entries.draft + fin.entries.waiting), n: fin.entries.draft + fin.entries.waiting, l: t("قيد لم يُرحَّل") };
    add("open", 0, 3, oi.total.count ? "فواتير العملاء المفتوحة" : "القيود حسب الحالة", oi.total.count ? "/finance/invoices?dir=sales" : jr, (
      <div className="opn"><div className="ctr"><div className="big">{lead.v}</div><div className={`mid ${lead.n ? "neg" : "pos"}`}>{num(lead.n)}</div><div className="sub2">{lead.l}</div></div>
        <div className="hz">{rows.map(([l, v, n, c]) => <div key={l}><span>{t(l)}</span><div><i className={c} style={{ width: `${(v / (2 * s2)) * 88}%` }} /><em>{num(n)}</em></div></div>)}
          <div className="hx"><span /><div>{[0, 1, 2].map((i) => <span key={i} style={{ insetInlineStart: `${i * 44}%` }}>{i * s2 >= 1000 ? `${num((i * s2) / 1000, 1)}K` : num(i * s2, 1)}</span>)}</div></div>
        </div>
      </div>
    ));
    const io = Math.max(Math.abs(fin.ar.ledger), Math.abs(fin.ap.ledger), 1);
    add("owed", 0, 1, "لنا وعلينا", "/finance/reports/aging", (
      <>
        <div className="io"><i style={{ width: `${(Math.max(0, fin.ar.ledger) / io) * 44}%` }} /><i style={{ width: `${(Math.max(0, fin.ap.ledger) / io) * 44}%` }} /></div>
        <div className="two-l dk"><span>{K(fin.ar.ledger)}</span><span>{K(fin.ap.ledger)}</span></div><div className="two-l"><span>{t("لنا")}</span><span>{t("علينا")}</span></div>
      </>
    ));
    const top = fin.expenses[0];
    add("topexp", 0, 1, "أكبر مصروف", is, top ? (
      <div className="ctr"><span className="neg text-[14px]">{top.name}</span><div className="big">{K(top.value)}</div>{pct(top.value, top.before, false) ?? <span className="sub2">{num((top.value / fin.expense) * 100)}% {t("من المصروفات")}</span>}</div>
    ) : none(t("لا توجد مصروفات مرحّلة في هذه الفترة.")));
    const debt = fin.equity > 0 ? fin.liabilities / fin.equity : null;
    add("debt", 0, 1, "المديونية", "/finance/balance-sheet", (
      <>
        <div className="dbt"><span>{t("إلى حقوق الملكية")}</span><b className={`mid ${debt === null ? "" : debt < 1 ? "pos" : "neg"}`}>{debt === null ? "—" : num(debt, 2)}</b></div>
        <div className="gauge" aria-hidden><i className="gr" style={{ flex: 1 }} /><i className="ye" style={{ flex: 0.5 }} /><i className="rd" style={{ flex: 1.5 }} />{debt !== null && <u style={{ insetInlineStart: `${Math.min(99, Math.max(0, (debt / 3) * 100))}%` }} />}</div>
        <div className="gx">{debt === null ? <span>{t("لم يُسجَّل رأس المال بعد")}</span> : <><span>0</span><span>1.50</span><span>3.00</span></>}</div>
      </>
    ));
    const pending = fin.entries.draft + fin.entries.waiting;
    add("journals", 0, 1, "القيود", jr, <div className="ctr"><div className="big">{num(fin.entries.posted)}</div><div className="sub2">{t("مُرحَّلة")}</div><div className={`mid ${pending ? "neg" : "pos"}`}>{num(pending)}</div><div className="sub2">{t("لم تُرحَّل بعد")}</div></div>);
    const held = fin.custody.held, share = Math.min(1, Math.max(0, held) / Math.max(fin.custody.given, held, 1)), ring = 2 * Math.PI * 40;
    add("custody", 0, 1, "عهد نقدية لدى الموظفين", ctx.has("ledger.view") ? "/finance/ledgers" : "/finance/accounts", (
      <div className="don" title={full(held)}><svg viewBox="0 0 100 100" aria-hidden><circle cx="50" cy="50" r="40" fill="none" stroke="#cfcfcf" strokeWidth="13" /><circle cx="50" cy="50" r="40" fill="none" stroke="#2b6cb0" strokeWidth="13" strokeDasharray={`${share * ring} ${ring}`} transform="rotate(-90 50 50)" /></svg><div><b>{K(held)}</b><small>{num(share * 100)}% {t("لم تُسوَّ")}</small></div></div>
    ));
    add("cash", 0, 1, "النقدية", "/finance/treasury", <div className="cr"><b className={fin.banks < 0 ? "neg" : "pos"}>{K(fin.banks)}</b><span>{t("في البنوك")}</span><b className={fin.box < 0 ? "neg" : "pos"}>{K(fin.box)}</b><span>{t("في الصندوق")}</span></div>);
    if (half) {
      const mx = Math.max(...[...low, ...high].map((e) => e.revenue), 1);
      const line = (e: (typeof drv)[number]) => <Link key={e.id} href={`/employees/${e.id}`}><span className="truncate">{names.get(e.id) ?? "—"}</span><span className="ob"><i style={{ width: `${(e.revenue / mx) * 100}%` }} /><i className={e.profit < 0 ? "r" : "g"} style={{ width: `${Math.min(1, Math.abs(e.profit) / e.revenue) * (e.revenue / mx) * 100}%` }} /></span><b className={e.profit < 0 ? "neg" : ""}>{num(e.profit)}</b></Link>;
      const h = (l: string) => <div className="ob-h"><span>{t(l)}</span><span>{t("الربحية")}</span></div>;
      add("drivers", 0, 2, "ربحية السائقين", `/finance/profitability?from=${fin.from}&to=${fin.to}`, <div className="obs">{h("الأقل أداءً")}{low.map(line)}{h("الأعلى أداءً")}{high.map(line)}</div>, 2);
    } else {
      add("drivers", 0, 2, "المصروفات حسب البند", is, fin.expenses.length ? bars(fin.expenses.slice(0, 7).map((e) => ({ id: e.id, name: e.name, value: e.value, href: `/finance/reports/ledger?account=${e.id}&from=${fin.from}&to=${fin.to}` }))) : none(t("لا توجد مصروفات مرحّلة في هذه الفترة.")), 2);
    }

    // ---- page 2: performance over the year
    const top12 = Math.max(...fin.series.flatMap((m) => [m.revenue, m.expense]), 1);
    add("months", 1, 3, "الإيرادات والمصروفات شهرياً", "/finance/reports/monthly", (
      <>
        <div className="inc3 st">{inc.map(([l, v], i) => <div key={l}><span>{t(l)}</span><b>{K(v)}</b>{fin.prev && pct(v, [fin.prev.revenue, fin.prev.expense, fin.prev.revenue - fin.prev.expense][i], i !== 1)}</div>)}</div>
        <div className="mb">{fin.series.map((m) => { const at = `${m.year}-${String(m.month).padStart(2, "0")}`; return <Link key={at} href={`/finance/income-statement?from=${at}-01&to=${at}-${new Date(m.year, m.month, 0).getDate()}`} className={m.on ? "on" : ""} title={`${month(m.year, m.month, "long")} · ${t("الإيرادات")}: ${full(m.revenue)} · ${t("المصروفات")}: ${full(m.expense)}`}><span className="mb-p"><i style={{ height: `${(m.revenue / top12) * 100}%` }} /><i className="or" style={{ height: `${(m.expense / top12) * 100}%` }} /></span><span>{month(m.year, m.month)}</span></Link>; })}</div>
        <div className="lg"><span><i />{t("الإيرادات")}</span><span><i className="or" />{t("المصروفات")}</span></div>
      </>
    ), 2);
    const hasBudget = fin.expenses.some((e) => e.budget);
    add("budget", 1, 3, hasBudget ? "أكبر المصروفات مقابل الموازنة" : "أكبر المصروفات", hasBudget ? "/finance/budget" : is, fin.expenses.length ? (
      <>
        {bars(fin.expenses.slice(0, 7).map((e) => ({ id: e.id, name: e.name, value: e.value, mark: e.budget, over: !!e.budget && e.value > e.budget * 1.1, href: `/finance/reports/ledger?account=${e.id}&from=${fin.from}&to=${fin.to}` })))}
        {hasBudget && <div className="lg"><span><i />{t("الفعلي")}</span><span><i className="or" />{t("زاد أكثر من 10%")}</span><span><u />{t("الموازنة")}</span></div>}
      </>
    ) : none(t("لا توجد مصروفات مرحّلة في هذه الفترة.")), 2);
    const cash = fin.series.map((m) => m.cash), lo = Math.min(0, ...cash), hi = Math.max(...cash, 1), pt = cash.map((v, i) => [24 + (i * 552) / 11, 160 - ((v - lo) / (hi - lo)) * 145]);
    const zero = 160 - ((0 - lo) / (hi - lo)) * 145, path = pt.map((p) => p.map((v) => v.toFixed(1)).join(",")).join(" ");
    add("flow", 1, 3, "رصيد النقدية خلال السنة", ctx.has("reports.view") ? "/finance/reports/cash-flow" : "/finance/treasury", (
      <>
        <div className="sub2">{t("الآن")} <b className="text-[var(--navy)]"><bdi dir="ltr">{num(fin.banks + fin.box)}</bdi> {kd}</b></div>
        {/* time runs with the reading direction, like the months under it */}
        <svg viewBox="0 0 600 175" className="mt-auto w-full rtl:-scale-x-100" role="img" aria-label={t("رصيد النقدية خلال السنة")}>
          <polygon points={`${pt[0][0]},${zero} ${path} ${pt[11][0]},${zero}`} fill="#2b6cb0" opacity=".16" /><line x1="0" x2="600" y1={zero} y2={zero} stroke="#9aa7ac" /><polyline points={path} fill="none" stroke="#2b6cb0" strokeWidth="2.5" />
          {pt.map((p, i) => <circle key={i} cx={p[0]} cy={p[1]} r="9" fill="transparent"><title>{`${month(fin.series[i].year, fin.series[i].month, "long")}: ${full(cash[i])}`}</title></circle>)}
        </svg>
        <div className="mx">{fin.series.map((m) => <span key={`${m.year}${m.month}`}>{month(m.year, m.month)}</span>)}</div>
      </>
    ), 2);

    // ---- page 3: balances
    const list = (l: { id: string; value: number }[]) => bars(l.map((x) => ({ ...x, name: names.get(x.id) ?? "—", href: `/finance/parties/${x.id}` })));
    const balance = (total: number, late: number, l: typeof customers) => <><div className="big start">{K(total)}</div><div className="sub2 mb-1">{t("متأخر")} <b className={late ? "neg" : ""}>{K(late)}</b></div>{l.length > 0 && list(l.slice(0, 3))}</>;
    add("customers", 2, 2, "لنا عند العملاء والمنصات", "/finance/customers", balance(fin.ar.ledger, fin.ar.late, customers));
    add("suppliers", 2, 2, "علينا للموردين", "/finance/suppliers", balance(fin.ap.ledger, fin.ap.late, suppliers));
    const adv = [...fin.platforms, ...fin.advances].filter((x) => x.id && Math.abs(x.value) >= 0.5).sort((a, b) => b.value - a.value);
    add("advances", 2, 2, "أرصدة المنصات والسائقين", "/finance/accounts", adv.length ? bars(adv.map((x) => ({ id: x.id!, name: x.name, value: x.value, href: `/finance/reports/ledger?account=${x.id}` }))) : none(t("لا توجد أرصدة مفتوحة.")));
  }

  const E = emps?.data ?? [], V = vehs?.data ?? [];
  if (canHr) {
    const active = E.filter((e) => e.job_type === "driver" && e.status === "active");
    const plat = new Map((groups?.data ?? []).map((g) => [g.id, (g.platform ?? "").toLowerCase()]));
    const on = (acc: (e: Emp) => string | null, words: string[]) => active.filter((e) => !!acc(e)?.trim() || (!!e.group_id && words.some((w) => plat.get(e.group_id!)?.includes(w)))).length;
    const list: [string, number][] = [["طلبات", on((e) => e.talabat_account, ["طلبات", "talabat"])], ["كيتا", on((e) => e.keeta_account, ["كيتا", "keeta"])], ["في إجازة", E.filter((e) => e.status === "on_leave").length], ["مشرفون وإداريون", E.filter((e) => e.job_type !== "driver" && e.status === "active").length]];
    add("people", 2, 2, "السائقون والموظفون", "/employees", <><div className="big start">{num(active.length)}</div><div className="sub2 mb-1">{t("سائق فعّال")}</div>{bars(list.map(([l, v]) => ({ id: l, name: t(l), value: v, href: "/employees" })))}</>);
  }
  if (canFleet && V.length > 0) {
    const free = V.filter((v) => v.status === "active" && !v.current_driver_id).length;
    add("fleet", 2, 2, "السيارات", "/vehicles", <><div className="big start">{num(V.length)}</div><div className={`sub2 mb-1 ${free ? "neg" : ""}`}>{num(free)} {t("بدون سائق")}</div>{bars(Object.entries(VEHICLE_STATUS_LABELS).map(([k, l]) => ({ id: k, name: t(l), value: V.filter((v) => v.status === k).length, href: "/vehicles" })).filter((x) => x.value))}</>);
  }

  // what needs a look, on the performance page (or beside the other tiles for people without finance)
  const expired = expiries.filter((e) => e.date < new Date().toISOString().slice(0, 10)).length;
  const notes: [string, string, string][] = [
    ...(fin && fin.entries.draft + fin.entries.waiting ? [["journal", `${num(fin.entries.draft + fin.entries.waiting)} ${t("قيد لم يُرحَّل بعد")}`, "/finance/journal"] as [string, string, string]] : []),
    ...(fin && fin.ar.lateCount ? [["clock", `${num(fin.ar.lateCount)} ${t("فاتورة عميل متأخرة")}، ${full(fin.ar.late)}`, "/finance/reports/aging"] as [string, string, string]] : []),
    ...(fin && fin.ap.lateCount ? [["clock", `${num(fin.ap.lateCount)} ${t("فاتورة مورد متأخرة")}، ${full(fin.ap.late)}`, "/finance/reports/aging?dir=purchase"] as [string, string, string]] : []),
    ...(requests?.count ? [["request", `${num(requests.count)} ${t("طلب صرف ينتظرك")}`, "/finance/requests"] as [string, string, string]] : []),
    ...(expired ? [["bad", `${num(expired)} ${t("مستند منتهي")}`, "/documents?expiring=1"] as [string, string, string]] : []),
  ];
  add("notes", fin ? 1 : 2, 3, "تحتاج نظرك", "/notifications", (
    <div className="nt">
      {notes.map(([i, l, h]) => <Link key={l} href={h}><Icon name={i} className="h-[18px] w-[18px] shrink-0 text-[#b4491f]" />{l}</Link>)}
      {expiries.filter((e) => e.date >= new Date().toISOString().slice(0, 10)).slice(0, Math.max(0, 6 - notes.length)).map((e, i) => <Link key={i} href={e.href}><Icon name="calendar" className="h-[18px] w-[18px] shrink-0 text-[#1f63ad]" /><span className="min-w-0 truncate">{t(e.label)} · {e.who.startsWith("سيارة ") ? `${t("سيارة")} ${e.who.slice(6)}` : t(e.who)}</span><span className="ms-auto whitespace-nowrap text-slate-600">{day(e.date)}</span></Link>)}
      {!notes.length && !expiries.length && none(t("لا يوجد شيء يحتاج نظرك الآن."))}
    </div>
  ), fin ? 2 : 1);

  const label = t(PERIODS.find(([k]) => k === period)![1]);
  return (
    <div className="exec">
      <h1 className="sr-only">{t("لوحة الإدارة")}</h1>
      <Flash error={sp.denied ? t("لا تملك صلاحية لفتح تلك الصفحة.") : undefined} />
      <DashGrid
        tiles={tiles}
        labels={{ pages: [t("نظرة عامة"), t("الأداء"), t("الذمم والتشغيل")], customise: t("تخصيص اللوحة"), done: t("إنهاء التخصيص"), earlier: t("قدّم"), later: t("أخّر"), hide: t("إخفاء"), show: t("إظهار"), dots: t("صفحات اللوحة") }}
        period={fin ? (
          <details key={period} className="relative">
            <summary className="per"><Icon name="calendar" className="h-[17px] w-[17px]" />{label}<Icon name="down" className="h-4 w-4" /></summary>
            <div className="menu start-0">{PERIODS.map(([k, l]) => <Link key={k} href={k === "quarter" ? "/dashboard" : `/dashboard?period=${k}`} aria-current={k === period ? "true" : undefined}>{t(l)}</Link>)}</div>
          </details>
        ) : <span />}
      />
    </div>
  );
}
