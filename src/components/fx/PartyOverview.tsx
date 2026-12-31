import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { requirePerm } from "@/lib/auth";
import { getI18n } from "@/lib/i18n";
import { partyAging, sumOf, type OpenInvoice } from "@/lib/invoices";
import { accountTotals, loadGl, monthBounds, monthlyTotals, rpcAll, todayIso } from "@/lib/gl";
import { PAYABLE, RECEIVABLE, daysOutstanding, monthsBack, moves, under } from "@/lib/fx";
import { Icon } from "../Icon";
import { Columns, Donut, FxCard, FxHead, HBars, Legend, N, PALETTE } from "./Fx";
import { Switch } from "./Client";

/** Receivables or payables at a glance: who, how old, how long it takes, and what came in against what was billed. */
export async function PartyOverview({ dir }: { dir: "sales" | "purchase" }) {
  const ctx = await requirePerm("finance", "view");
  const { t, lang, locale, money, date } = await getI18n();
  const supabase = await createClient();
  const S = dir === "sales", company = ctx.company!.id, today = todayIso(), months = monthsBack(monthBounds().ym, 12);
  const [gl, monthly, tot, aging, open, terms] = await Promise.all([
    loadGl(supabase), monthlyTotals(supabase, company, months), accountTotals(supabase, company, null, months[11].to),
    partyAging(supabase, company, dir, today),
    rpcAll<OpenInvoice>(supabase, "invoice_open", { p_company: company, p_direction: dir, p_asof: today }),
    supabase.from("invoices").select("invoice_date, due_date, amount").eq("company_id", company).eq("direction", dir).eq("status", "active").not("due_date", "is", null).gte("invoice_date", months[0].from).limit(1000),
  ]);
  const ids = [...new Set([...aging.map((a) => a.party_id), ...open.map((o) => o.party_id)])];
  const { data: parties } = ids.length ? await supabase.from("parties").select("id, name, name_en").in("id", ids) : { data: [] };
  const name = new Map((parties ?? []).map((p) => [p.id, lang === "en" ? p.name_en || p.name : p.name]));
  const who = (id: string) => name.get(id) ?? "—";
  const total = sumOf(aging, "open_total"), late = sumOf(aging, "late_total");
  const acc = under(gl, S ? RECEIVABLE : PAYABLE), x = moves(tot, acc), closing = S ? x.debit - x.credit : x.credit - x.debit;
  const run = daysOutstanding(monthly, acc, closing, S ? "debit" : "credit"), m6 = months.slice(-6), r6 = run.slice(-6);
  const label = (m: { year: number; month: number }) => new Date(m.year, m.month - 1, 1).toLocaleDateString(locale, { month: "short" });
  // agreed days to pay, weighted by invoice amount
  const w = (terms.data ?? []).reduce((s, i) => [s[0] + Number(i.amount) * Math.max(0, (Date.parse(i.due_date!) - Date.parse(i.invoice_date)) / 864e5), s[1] + Number(i.amount)], [0, 0]);
  const agreed = w[1] ? Math.round(w[0] / w[1]) : 0;
  const top = aging.filter((a) => Number(a.open_total) > 0).sort((a, b) => Number(b.open_total) - Number(a.open_total));
  const buckets = [["لم تستحق", "not_due"], ["1–30", "d30"], ["31–60", "d60"], ["61–90", "d90"], ["+90", "older"]] as const;
  const byMonth = new Map<string, number>();
  for (const o of open) { const k = (o.due_date ?? o.invoice_date).slice(0, 7); byMonth.set(k, (byMonth.get(k) ?? 0) + Number(o.left_amount)); }
  const lateList = open.filter((o) => o.due_date && o.due_date < today).sort((a, b) => a.due_date!.localeCompare(b.due_date!));
  const settled = run.reduce((s, r) => s + r.settled, 0), billed = run.reduce((s, r) => s + r.billed, 0);
  const none = <p className="fx-none">{t("لا توجد فواتير مفتوحة.")}</p>;
  const kd = t("د.ك"), partyHref = (id: string) => `/finance/parties/${id}`;
  const slices = [...top.slice(0, 7).map((a) => ({ name: who(a.party_id), value: Number(a.open_total), href: partyHref(a.party_id) })), ...(top.length > 7 ? [{ name: t("أخرى"), value: top.slice(7).reduce((s, a) => s + Number(a.open_total), 0) }] : [])];
  const links: [string, string, string][] = S
    ? [["/finance/customers", "العملاء", "receivable"], ["/finance/invoices?dir=sales", "الفواتير", "documents"], ...(ctx.has("voucher.issue") ? [["/finance/vouchers/receipt", "سند قبض", "receipt"] as [string, string, string]] : []), ["/finance/reports/aging", "أعمار الديون", "clock"], ["/finance/reports/sales", "تقرير المبيعات", "reports"]]
    : [["/finance/suppliers", "الموردون", "payable"], ["/finance/invoices?dir=purchase", "الفواتير", "documents"], ...(ctx.has("voucher.issue") ? [["/finance/vouchers/payment", "سند صرف", "receipt"] as [string, string, string]] : []), ["/finance/requests", "طلبات الصرف", "request"], ["/finance/reports/aging?dir=purchase", "أعمار الديون", "clock"]];

  return (
    <div className="fx">
      <FxHead title={S ? t("نظرة عامة على العملاء") : t("نظرة عامة على الموردين")} sub={`${t("حتى")} ${date(today)}`} actions={<>
        {ctx.can("finance", "create") && <Link href={`/finance/invoices/new?dir=${dir}`}><Icon name="plus" /> {S ? t("فاتورة عميل") : t("فاتورة مورد")}</Link>}
        <Link href="/finance"><Icon name="apps" /> {t("كل شاشات المالية")}</Link></>} />
      <div className="fx-cards">
        <FxCard title={S ? t("لنا عند العملاء") : t("علينا للموردين")} sub={t("إجمالي الفواتير المفتوحة")} href={S ? "/finance/customers" : "/finance/suppliers"} kpi={<><b><N v={total} /></b><span>{kd}</span></>}>
          <div className="fx-bd">{top.length ? <Switch label={t("طريقة العرض")} options={[
            { label: S ? t("حسب العميل") : t("حسب المورد"), body: <Donut data={slices} fmt={money} /> },
            { label: t("حسب شهر الاستحقاق"), body: <Columns fmt={money} data={[...byMonth].sort().slice(-8).map(([k, v]) => ({ label: `${k.slice(5)}/${k.slice(2, 4)}`, v: [v] }))} series={[{ name: t("المفتوح"), color: PALETTE[0] }]} /> },
          ]} /> : none}</div>
        </FxCard>
        <FxCard title={t("أعمار الديون")} sub={t("المتأخر واللي لسه ما استحقش")} href={`/finance/reports/aging${S ? "" : "?dir=purchase"}`} kpi={<><b className={late > 0 ? "neg" : "pos"}>{total ? Math.round((late / total) * 100) : 0}%</b><span>{t("متأخر")}: {money(late)}</span></>}>
          <div className="fx-bd"><h3>{t("حسب أيام التأخير")}</h3>{total > 0 ? <Columns fmt={money} data={buckets.map(([l, k]) => ({ label: l === "لم تستحق" ? t(l) : l, v: k === "not_due" ? [sumOf(aging, k), 0] : [0, sumOf(aging, k)] }))} series={[{ name: t("لم تستحق"), color: PALETTE[0] }, { name: t("متأخرة"), color: PALETTE[1] }]} /> : none}</div>
        </FxCard>
        <FxCard title={S ? t("أكبر 10 عملاء") : t("أكبر 10 موردين")} sub={t("المتأخر مقابل اللي لسه ما استحقش")} kpi={<><b><N v={top.slice(0, 10).reduce((s, a) => s + Number(a.open_total), 0)} /></b><span>{kd}</span></>}>
          <div className="fx-bd">{top.length ? <><HBars fmt={money} rows={top.slice(0, 10).map((a) => ({ name: who(a.party_id), href: partyHref(a.party_id), parts: [{ v: Number(a.open_total) - Number(a.late_total), color: PALETTE[0] }, { v: Number(a.late_total), color: PALETTE[1] }] }))} /><Legend items={[{ name: t("لم تستحق"), color: PALETTE[0] }, { name: t("متأخرة"), color: PALETTE[1] }]} /></> : none}</div>
        </FxCard>
        <FxCard title={S ? t("متوسط أيام التحصيل") : t("متوسط أيام السداد")} sub={agreed ? t("الفعلي مقابل المتفق عليه في الفواتير") : t("آخر 6 أشهر")} kpi={<><b>{r6[5].days || "—"}</b><span>{t("يوم")}</span>{agreed > 0 && <span>{t("المتفق عليه")}: <b>{agreed}</b></span>}</>}>
          <div className="fx-bd"><h3>{t("حسب الشهر")}</h3>{r6.some((r) => r.days) ? <Columns fmt={(n) => `${n} ${t("يوم")}`} data={m6.map((m, i) => ({ label: label(m), v: agreed ? [r6[i].days, agreed] : [r6[i].days] }))} series={[{ name: t("الفعلي"), color: PALETTE[0] }, ...(agreed ? [{ name: t("المتفق عليه"), color: PALETTE[1] }] : [])]} /> : none}</div>
        </FxCard>
        <FxCard title={S ? t("متابعة التحصيل") : t("متابعة السداد")} sub={t("آخر 12 شهراً")} kpi={<><b className="pos"><N v={settled} /></b><span>{kd}</span>{billed > 0 && <span>{t("من المفوتر")}: <b>{Math.round((settled / billed) * 100)}%</b></span>}</>}>
          <div className="fx-bd"><h3>{S ? t("المحصّل مقابل المفوتر") : t("المدفوع مقابل المفوتر")}</h3>{billed + settled > 0 ? <Columns fmt={money} data={m6.map((m, i) => ({ label: label(m), v: [r6[i].billed, r6[i].settled] }))} series={[{ name: t("المفوتر"), color: PALETTE[0] }, { name: S ? t("المحصّل") : t("المدفوع"), color: PALETTE[2] }]} /> : none}</div>
        </FxCard>
        <FxCard title={t("تحتاج متابعة")} sub={t("الأقدم أولاً")} count={lateList.length}>
          {lateList.length ? <div className="fx-li">{lateList.slice(0, 6).map((o) => <Link key={o.id} href={`/finance/invoices/${o.id}`}><span>{who(o.party_id)}<small><bdi>{o.reference || o.serial}</bdi> · {t("متأخرة")} {Math.round((Date.parse(today) - Date.parse(o.due_date!)) / 864e5)} {t("يوم")}</small></span><b className="n">{money(o.left_amount)}</b></Link>)}</div> : <p className="fx-none">{t("لا توجد فواتير متأخرة.")}</p>}
        </FxCard>
        <FxCard title={t("روابط سريعة")}><div className="fx-li">{links.map(([h, l, i]) => <Link key={h} href={h}><Icon name={i} /><span>{t(l)}</span></Link>)}</div></FxCard>
      </div>
    </div>
  );
}
