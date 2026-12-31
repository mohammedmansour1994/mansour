import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { requirePerm } from "@/lib/auth";
import { getI18n } from "@/lib/i18n";
import { peopleNames } from "@/lib/people";
import { STATUS_BADGES, accLabel, accountTotals, byGroup, loadGl, monthBounds, monthlyTotals, rolledBalance, sp1, sumType, todayIso } from "@/lib/gl";
import { PAYABLE, RECEIVABLE, daysOutstanding, monthsBack, moves, under } from "@/lib/fx";
import { Icon } from "@/components/Icon";
import { Columns, Donut, FxCard, FxHead, N, PALETTE } from "@/components/fx/Fx";
import { Switch } from "@/components/fx/Client";

const CHANGE: Record<string, string> = { submitted: "أُرسل للترحيل", approved: "اعتُمد", rejected: "رُفض", posted: "رُحِّل", edited: "عُدّل", reversed: "حُذف" };

/** General ledger overview: balances, results, days to collect and pay, latest changes and what is waiting. */
export default async function GlOverview({ searchParams }: PageProps<"/finance/gl">) {
  const ctx = await requirePerm("finance", "view");
  const sp = await searchParams;
  const { t, lang, locale, money, date } = await getI18n();
  const supabase = await createClient();
  const company = ctx.company!.id, mb = monthBounds(sp1(sp, "month")), months = monthsBack(mb.ym, 12);
  const asofDate = mb.to < todayIso() ? mb.to : todayIso();
  const [gl, monthly, tot, changes, waiting] = await Promise.all([
    loadGl(supabase),
    monthlyTotals(supabase, company, months),
    accountTotals(supabase, company, null, mb.to),
    supabase.from("journal_approvals").select("id, decision, comment, actor, at, journal_entries!inner(id, entry_no, description, company_id)").eq("journal_entries.company_id", company).order("at", { ascending: false }).limit(5),
    supabase.from("journal_entries").select("id, entry_no, entry_date, description, status, journal_lines(debit)", { count: "exact" }).eq("company_id", company).in("status", ["draft", "submitted", "approved", "rejected"]).lte("entry_date", mb.to).order("entry_date", { ascending: false }).limit(6),
  ]);
  type Change = { id: string; decision: string; comment: string | null; actor: string | null; at: string; journal_entries: { id: string; entry_no: number; description: string } };
  const list = (changes.data ?? []) as unknown as Change[];
  const names = await peopleNames(supabase, list.map((x) => x.actor));
  const label = (m: { year: number; month: number }) => new Date(m.year, m.month - 1, 1).toLocaleDateString(locale, { month: "short" });
  const net = (codes: string[], side: "debit" | "credit") => { const x = moves(tot, under(gl, codes)); return side === "debit" ? x.debit - x.credit : x.credit - x.debit; };
  const dso = daysOutstanding(monthly, under(gl, RECEIVABLE), net(RECEIVABLE, "debit"), "debit").slice(-6);
  const dpo = daysOutstanding(monthly, under(gl, PAYABLE), net(PAYABLE, "credit"), "credit").slice(-6);
  const m6 = months.slice(-6), inYear = months.map((m, i) => ({ m, i })).filter((x) => x.m.year === mb.year);
  const rev = monthly.map((x) => sumType(gl, x, "revenue")), exp = monthly.map((x) => sumType(gl, x, "expense"));
  const ytd = (l: number[]) => inYear.reduce((s, x) => s + l[x.i], 0), cur = monthly[11];
  const profit = ytd(rev) - ytd(exp);
  const groups = ["11", "12", "21", "3"].flatMap((c) => gl.byCode.get(c) ?? []).map((a) => ({ a, v: rolledBalance(gl, tot, a) }));
  const share = (type: "revenue" | "expense") => { const l = byGroup(gl, cur, type).filter((g) => g.value > 0), top = l.slice(0, 5).map((g) => ({ name: accLabel(g.acc, lang), value: g.value, href: `/finance/reports/ledger?account=${g.acc.id}&from=${mb.from}&to=${mb.to}` })); const rest = l.slice(5).reduce((s, g) => s + g.value, 0); return rest > 0 ? [...top, { name: t("أخرى"), value: rest }] : top; };
  const none = <p className="fx-none">{t("لا توجد قيود مُرحَّلة في هذه الفترة.")}</p>;
  const links: [string, string, string][] = [
    ["/finance/reports/ledger", "كشف حساب الأستاذ", "ledger"], ["/finance/journal", "إدارة القيود", "journal"], ["/finance/analyzer", "محلل القيود", "apps"],
    ...(ctx.can("finance", "create") ? [["/finance/expense", "تسجيل مصروف / إيراد", "plus"] as [string, string, string]] : []), ["/finance/reconcile", "التسوية البنكية", "bank"], ["/finance/statements", "القوائم المالية", "reports"],
  ];
  const daysCard = (title: string, sub: string, d: typeof dso, href: string) => {
    const on = d.filter((x) => x.days > 0), last = d[d.length - 1].days;
    return (
      <FxCard title={title} sub={sub} href={href} kpi={<><b className="n">{last || "—"}</b><span>{t("يوم، حتى")} {label(mb)}</span></>}>
        <div className="fx-bd"><h3>{t("حسب الشهر")}</h3>{on.length ? <Columns fmt={(n) => `${n} ${t("يوم")}`} data={m6.map((m, i) => ({ label: label(m), v: [d[i].days] }))} series={[{ name: t("يوم"), color: PALETTE[0] }]} /> : none}</div>
      </FxCard>
    );
  };

  return (
    <div className="fx">
      <FxHead title={t("نظرة عامة على الأستاذ العام")} sub={`${t("الأرصدة حتى")} ${date(asofDate)}`} actions={<Link href="/finance"><Icon name="apps" /> {t("كل شاشات المالية")}</Link>}>
        <form className="fx-flt"><label>{t("الشهر")}<input type="month" name="month" defaultValue={mb.ym} /></label><button className="fx-go">{t("عرض")}</button></form>
      </FxHead>
      <div className="fx-cards">
        <FxCard title={t("روابط سريعة")}><div className="fx-li">{links.map(([h, l, i]) => <Link key={h} href={h}><Icon name={i} /><span>{t(l)}</span></Link>)}</div></FxCard>
        <FxCard title={t("أرصدة الحسابات")} sub={t("حتى نهاية الشهر المختار")} href="/finance/statements?tab=bs">
          <table className="fx-t"><thead><tr><th>{t("المجموعة")}</th><th className="e">{t("الرصيد")}</th></tr></thead><tbody>
            {groups.map((g) => <tr key={g.a.id}><td>{accLabel(g.a, lang)}</td><td className={`e n ${g.v < 0 ? "neg" : ""}`}>{money(g.v)}</td></tr>)}
            <tr><td>{t("نتيجة السنة")}</td><td className={`e n ${profit < 0 ? "neg" : "pos"}`}>{money(profit)}</td></tr>
          </tbody></table>
        </FxCard>
        <FxCard title={t("آخر التغييرات على القيود")} sub={t("الأحدث أولاً")}>
          {list.length ? <div className="fx-li">{list.map((x) => <Link key={x.id} href={`/finance/journal?e=${x.journal_entries.id}`}><span>{t("قيد رقم")} <bdi>#{x.journal_entries.entry_no}</bdi><small>{x.journal_entries.description}</small><small>{names.get(x.actor ?? "") ?? "—"} · <bdi>{date(x.at)}</bdi></small></span><b>{t(CHANGE[x.decision] ?? x.decision)}</b></Link>)}</div> : <p className="fx-none">{t("لا توجد تغييرات بعد.")}</p>}
        </FxCard>
        {daysCard(t("متوسط أيام التحصيل"), t("كام يوم بناخد لحد ما العميل يدفع"), dso, "/finance/ar")}
        <FxCard title={t("الإيرادات")} sub={t("من أول السنة")} href="/finance/statements?tab=nature&col=y-ly" kpi={<><b><N v={ytd(rev)} /></b><span>{t("د.ك")}</span></>}>
          <div className="fx-bd">{rev.some((x) => x > 0) ? <Switch label={t("طريقة العرض")} options={[
            { label: t("حسب الشهر"), body: <Columns fmt={money} data={m6.map((m, i) => ({ label: label(m), v: [rev[i + 6]] }))} series={[{ name: t("الإيرادات"), color: PALETTE[0] }]} /> },
            { label: t("مصادر الشهر المختار"), body: share("revenue").length ? <Donut data={share("revenue")} fmt={money} /> : none },
          ]} /> : none}</div>
        </FxCard>
        <FxCard title={t("المصروفات")} sub={t("من أول السنة")} href="/finance/statements?tab=nature&col=y-ly" kpi={<><b><N v={ytd(exp)} /></b><span>{t("د.ك")}</span></>}>
          <div className="fx-bd">{exp.some((x) => x > 0) ? <Switch label={t("طريقة العرض")} options={[
            { label: t("بنود الشهر المختار"), body: share("expense").length ? <Donut data={share("expense")} fmt={money} /> : none },
            { label: t("حسب الشهر"), body: <Columns fmt={money} data={m6.map((m, i) => ({ label: label(m), v: [exp[i + 6]] }))} series={[{ name: t("المصروفات"), color: PALETTE[1] }]} /> },
          ]} /> : none}</div>
        </FxCard>
        {daysCard(t("متوسط أيام السداد"), t("كام يوم بناخد لحد ما ندفع للمورد"), dpo, "/finance/ap")}
        <FxCard title={t("قيود تنتظر الترحيل")} count={waiting.count ?? 0} href={`/finance/journal?status=draft&from=${mb.year}-01-01`}>
          {waiting.data?.length ? <table className="fx-t"><thead><tr><th>{t("القيد")}</th><th>{t("التاريخ")}</th><th className="e">{t("المبلغ")}</th></tr></thead><tbody>{waiting.data.map((e) => <tr key={e.id}><td><Link href={`/finance/journal?e=${e.id}`}>#{e.entry_no}</Link> <span className="mut">{t(STATUS_BADGES[e.status].label)}</span></td><td><bdi>{date(e.entry_date)}</bdi></td><td className="e n">{money(e.journal_lines.reduce((s, l) => s + Number(l.debit), 0))}</td></tr>)}</tbody></table> : <p className="fx-none">{t("كل القيود مُرحَّلة")}</p>}
        </FxCard>
      </div>
    </div>
  );
}
