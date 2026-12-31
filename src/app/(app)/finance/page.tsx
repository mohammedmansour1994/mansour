import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { requirePerm, type Cap } from "@/lib/auth";
import { getI18n } from "@/lib/i18n";
import { monthBounds, sp1, sumType, accountTotals, loadGl } from "@/lib/gl";
import { financeFigures } from "@/lib/dashboard";
import { closeStatus, monthsBack } from "@/lib/fx";
import { Flash } from "@/components/ui";
import { Columns, Donut, HBars, Legend, Line, N, Tile, PALETTE } from "@/components/fx/Fx";
import { HomeTabs } from "@/components/fx/Client";

const G = ({ title, children }: { title: string; children: React.ReactNode }) => <section className="fx-grp"><h2>{title}</h2><div className="fx-tiles">{children}</div></section>;

/** Finance home: every screen as a tile, in groups, with the figures people check first on the tiles themselves. */
export default async function FinanceHome({ searchParams }: PageProps<"/finance">) {
  const ctx = await requirePerm("finance", "view");
  const sp = await searchParams;
  const { t, lang, locale, money } = await getI18n();
  const supabase = await createClient();
  const company = ctx.company!.id;
  const now = monthBounds(), months = monthsBack(now.ym, 3);
  const [f, close, asof, gl] = await Promise.all([
    financeFigures(supabase, company, "year", lang),
    closeStatus(supabase, company, months, t, money, lang),
    accountTotals(supabase, company, null, now.to),
    loadGl(supabase),
  ]);
  const create = ctx.can("finance", "create"), cap = (c: Cap) => ctx.has(c);
  const mName = (y: number, m: number, l: "short" | "long" = "short") => new Date(y, m - 1, 1).toLocaleDateString(locale, { month: l });
  const last6 = f.series.slice(-6), pending = f.entries.draft + f.entries.waiting;
  // the month to close: the oldest of the last three that is still open
  const c = close.find((x) => !x.closed) ?? close[2], cm = monthBounds(c.ym), pct = Math.round((c.done / c.tasks.length) * 100);
  const diff = c.tasks.filter((x) => x.state === "diff"), late = c.tasks.filter((x) => x.late > 0), banks = c.tasks.filter((x) => x.key.startsWith("bank-") && x.state !== "done");
  const tone = (n: number) => (n < 0 ? "neg" : "");
  const bal = [["asset", "الأصول"], ["liability", "الخصوم"], ["equity", "حقوق الملكية"]].map(([k, l]) => ({ l: t(l), v: sumType(gl, asof, k as "asset") }));
  const cut = (l: typeof f.expenses, n: number) => [...l.slice(0, n).map((x) => ({ name: x.name, value: x.value })), ...(l.length > n ? [{ name: t("أخرى"), value: l.slice(n).reduce((s, x) => s + x.value, 0) }] : [])];
  const flash = <Flash ok={sp.ok ? t("تم الحفظ") : undefined} error={sp1(sp, "error") || undefined} />;
  const kd = t("د.ك");

  const statements = (
    <>
      <Tile href="/finance/statements?tab=bs" title={t("الميزانية")} sub={t("بالمقارنة والتعليقات")} icon="balance" />
      <Tile href="/finance/statements?tab=nature" title={t("الأرباح والخسائر")} sub={t("حسب نوع المصروف")} icon="income" />
      <Tile href="/finance/statements?tab=fn&view=flow" title={t("هوامش الربح")} sub={t("عرض الشلال")} icon="perf" />
      <Tile href="/finance/statements?tab=cf" title={t("التدفقات النقدية")} icon="cashflow" />
      <Tile href="/finance/statements?tab=eq" title={t("التغير في حقوق الملكية")} icon="reports" />
    </>
  );

  const tabs = [
    {
      key: "main", label: t("المحاسبة المالية"),
      body: (
        <G title={t("نظرة سريعة")}>
          <Tile href={`/finance/journal?status=draft&from=${now.year}-01-01`} title={t("قيود لم تُرحَّل")} sub={t("من أول السنة")} num={pending} tone={pending ? "neg" : "pos"} unit={t("قيد")} />
          <Tile href="/finance/statements?tab=nature&col=y-ly" title={t("صافي الربح")} sub={t("من أول السنة")} num={<N v={f.profit} />} tone={`sm ${f.profit < 0 ? "neg" : "pos"}`} unit={kd} />
          <Tile href="/finance/treasury" title={t("النقدية والبنوك")} sub={t("الرصيد الآن")} num={<N v={f.box + f.banks} />} tone={`sm ${tone(f.box + f.banks)}`} unit={kd} />
          <Tile cls="w2" href="/finance/gl" title={t("الإيرادات والمصروفات")} sub={t("آخر 12 شهراً")}><Line a={f.series.map((x) => x.revenue)} b={f.series.map((x) => x.expense)} /><Legend items={[{ name: t("الإيرادات"), color: "#2c6ba3" }, { name: t("المصروفات"), color: PALETTE[1] }]} /></Tile>
          <Tile href="/finance/close" title={t("إقفال الشهر")} sub={mName(cm.year, cm.month, "long")} num={`${pct}%`} tone={pct === 100 ? "pos" : pct < 50 ? "neg" : "wrn"} unit={`${c.done} ${t("من")} ${c.tasks.length} ${t("خطوة")}`} />
          <Tile cls="w3 h2" href="/finance/statements?tab=nature" title={t("الأداء الشهري")} sub={t("آخر 6 أشهر")}>
            <div style={{ marginTop: 14 }}><Columns height={215} fmt={money} data={last6.map((x) => ({ label: mName(x.year, x.month), v: [x.revenue, x.expense] }))} series={[{ name: t("الإيرادات"), color: PALETTE[0] }, { name: t("المصروفات"), color: PALETTE[1] }]} /></div>
            {!last6.some((x) => x.revenue || x.expense) && <p className="fx-none">{t("لا توجد قيود مُرحَّلة في هذه الفترة.")}</p>}
          </Tile>
          <Tile cls="w2 h2" href="/finance/gl" title={t("توزيع المصروفات")} sub={t("من أول السنة")}><div style={{ marginBlock: "auto" }}><Donut data={cut(f.expenses, 5)} fmt={money} center={f.expense > 0 ? String(Math.round(f.expense).toLocaleString("en-US")) : undefined} /></div></Tile>
          <Tile cls="blue" href="/finance/statements" title={t("القوائم المالية")} sub={t("مقارنة، شلال، وتعليقات")} icon="reports" />
          <Tile href="/finance/analyzer" title={t("محلل القيود")} sub={t("حلّل أي رقم بأي ترتيب")} icon="apps" />
          <Tile href="/finance/journal?e=first" title={t("إدارة القيود")} sub={t("القائمة وجنبها تفاصيل القيد")} icon="journal" />
          <Tile cls="w2" href="/finance/statements?tab=bs" title={t("أرصدة الأستاذ العام")}><div className="fx-t" style={{ marginBlock: "auto", display: "grid", gap: 9 }}>{bal.map((b) => <p key={b.l} style={{ display: "flex", justifyContent: "space-between" }}><span>{b.l}</span><b className={`n ${tone(b.v)}`}>{money(b.v)}</b></p>)}</div></Tile>
          <Tile cls="w2" href="/finance/ar" title={t("مطابقة الذمم مع الأستاذ")}><div style={{ marginTop: 10 }}><HBars fmt={money} rows={[{ name: `${t("العملاء")} · ${t("الفواتير")}`, parts: [{ v: f.ar.open, color: PALETTE[0] }] }, { name: `${t("العملاء")} · ${t("الأستاذ")}`, parts: [{ v: f.ar.ledger, color: "#2c6ba3" }] }]} /></div></Tile>
          <Tile href="/finance/gl" title={t("نظرة عامة على الأستاذ")} icon="ledger" />
          <Tile href="/finance/ar" title={t("نظرة عامة على العملاء")} icon="receivable" />
          <Tile href="/finance/ap" title={t("نظرة عامة على الموردين")} icon="payable" />
          <Tile href="/finance/reports/ledger" title={t("كشف حساب الأستاذ")} sub={t("حركة أي حساب")} icon="sheet" />
          <Tile href="/finance/dashboard" title={t("لوحة المالية")} icon="reports" />
        </G>
      ),
    },
    {
      key: "gl", label: t("الأستاذ العام"),
      body: (
        <>
          <G title={t("البدء السريع")}>
            <Tile href="/finance/journal?e=first" title={t("إدارة القيود")} sub={t("القائمة وجنبها تفاصيل القيد")} icon="journal" />
            {create && <Tile href="/finance/expense" title={t("تسجيل مصروف / إيراد")} icon="plus" />}
            {cap("je.create") && <Tile href="/finance/employee-txn" title={t("حركة على حساب موظف")} icon="employees" />}
            <Tile href="/finance/accounts" title={t("دليل الحسابات والبنوك")} icon="accounts" />
            <Tile href="/finance/reports/ledger" title={t("كشف حساب الأستاذ")} sub={t("حركة أي حساب")} icon="ledger" />
            <Tile href="/finance/trial-balance" title={t("ميزان المراجعة")} icon="trial" />
          </G>
          <G title={t("تحليل الأستاذ العام")}>
            <Tile href="/finance/gl" title={t("نظرة عامة على الأستاذ")} icon="dashboard" />
            <Tile href="/finance/analyzer" title={t("محلل القيود")} icon="apps" />
            <Tile href="/finance/dashboard" title={t("لوحة المالية")} icon="finance" />
            <Tile href="/finance/profitability" title={t("الربحية")} sub={t("السائقين والسيارات")} icon="trend" />
            {(ctx.can("finance", "edit") || cap("users.manage")) && <Tile href="/finance/audit" title={t("سجل التغييرات")} sub={t("مين غيّر إيه وإمتى")} icon="database" />}
          </G>
        </>
      ),
    },
    {
      key: "ar", label: t("العملاء"),
      body: (
        <>
          <G title={t("المؤشرات")}>
            <Tile href="/finance/ar" title={t("لنا عند العملاء")} sub={t("الرصيد المفتوح")} num={<N v={f.ar.open} />} tone="sm" unit={kd} />
            <Tile href="/finance/reports/aging" title={t("متأخر التحصيل")} sub={`${f.ar.lateCount} ${t("فاتورة متأخرة")}`} num={<N v={f.ar.late} />} tone={`sm ${f.ar.late > 0 ? "neg" : "pos"}`} unit={kd} />
            <Tile cls="w2" href="/finance/ar" title={t("الفواتير المفتوحة")}><div style={{ marginTop: 10 }}><HBars fmt={money} rows={[{ name: t("متأخرة"), parts: [{ v: f.openInvoices.late.amount, color: PALETTE[1] }] }, { name: t("لم تستحق"), parts: [{ v: f.openInvoices.later.amount + f.openInvoices.part.amount, color: PALETTE[0] }] }]} /></div></Tile>
          </G>
          <G title={t("الشغل اليومي")}>
            <Tile href="/finance/ar" title={t("نظرة عامة على العملاء")} icon="dashboard" />
            <Tile href="/finance/customers" title={t("العملاء")} icon="receivable" />
            {create && <Tile href="/finance/invoices/new?dir=sales" title={t("فاتورة عميل")} icon="plus" />}
            <Tile href="/finance/invoices?dir=sales" title={t("الفواتير")} icon="documents" />
            {cap("voucher.issue") && <Tile href="/finance/vouchers/receipt" title={t("سند قبض")} icon="receipt" />}
            <Tile href="/finance/reports/aging" title={t("أعمار الديون")} icon="clock" />
            <Tile href="/finance/reports/sales" title={t("تقرير المبيعات")} icon="reports" />
          </G>
        </>
      ),
    },
    {
      key: "ap", label: t("الموردون"),
      body: (
        <>
          <G title={t("المؤشرات")}>
            <Tile href="/finance/ap" title={t("علينا للموردين")} sub={t("الرصيد المفتوح")} num={<N v={f.ap.open} />} tone="sm" unit={kd} />
            <Tile href="/finance/reports/aging?dir=purchase" title={t("متأخر السداد")} sub={`${f.ap.lateCount} ${t("فاتورة متأخرة")}`} num={<N v={f.ap.late} />} tone={`sm ${f.ap.late > 0 ? "neg" : "pos"}`} unit={kd} />
          </G>
          <G title={t("الشغل اليومي")}>
            <Tile href="/finance/ap" title={t("نظرة عامة على الموردين")} icon="dashboard" />
            <Tile href="/finance/suppliers" title={t("الموردون")} icon="payable" />
            {create && <Tile href="/finance/invoices/new?dir=purchase" title={t("فاتورة مورد")} icon="plus" />}
            <Tile href="/finance/invoices?dir=purchase" title={t("الفواتير")} icon="documents" />
            {cap("voucher.issue") && <Tile href="/finance/vouchers/payment" title={t("سند صرف")} icon="receipt" />}
            <Tile href="/finance/requests" title={t("طلبات الصرف")} icon="request" />
            <Tile href="/finance/reports/aging?dir=purchase" title={t("أعمار الديون")} icon="clock" />
          </G>
        </>
      ),
    },
    {
      key: "bank", label: t("البنوك والنقدية"),
      body: (
        <>
          <G title={t("المؤشرات")}>
            <Tile href="/finance/treasury" title={t("في البنوك")} num={<N v={f.banks} />} tone={`sm ${tone(f.banks)}`} unit={kd} />
            <Tile href="/finance/treasury" title={t("في الصندوق")} num={<N v={f.box} />} tone={`sm ${tone(f.box)}`} unit={kd} />
            <Tile href="/finance/reconcile" title={t("بنوك لم تُطابَق")} sub={mName(cm.year, cm.month, "long")} num={banks.length} tone={banks.length ? "neg" : "pos"} unit={t("حساب")} />
            <Tile cls="w2" href="/finance/statements?tab=cf" title={t("رصيد النقدية خلال السنة")}><Line a={f.series.map((x) => x.cash)} /></Tile>
          </G>
          <G title={t("الشغل اليومي")}>
            <Tile href="/finance/treasury" title={t("الخزينة والبنوك")} sub={t("التحويل بين الحسابات")} icon="wallet" />
            <Tile href="/finance/reconcile" title={t("التسوية البنكية")} icon="bank" />
            {(cap("voucher.issue") || cap("ledger.view") || cap("reports.view")) && <Tile href="/finance/vouchers" title={t("سندات الصرف والقبض")} icon="receipt" />}
            {cap("reports.view") && <Tile href="/finance/reports/cash-flow" title={t("قائمة التدفقات النقدية")} icon="cashflow" />}
          </G>
        </>
      ),
    },
    {
      key: "close", label: t("إقفال الشهر"),
      body: (
        <G title={`${t("إقفال شهر")} ${mName(cm.year, cm.month, "long")} ${cm.year}`}>
          <Tile href={`/finance/close?month=${c.ym}`} title={t("تقدم الإقفال")} sub={t("نسبة الخطوات المكتملة")}>
            <b className={`n ${pct === 100 ? "pos" : pct < 50 ? "neg" : "wrn"}`} style={{ marginTop: "auto" }}>{pct}%</b>
            <div className="fx-bul" style={{ marginTop: 9, marginBottom: 14 }}><i style={{ width: `${pct}%`, background: pct === 100 ? "#30914c" : pct < 50 ? "#cc1919" : "#e78c07" }} /><u style={{ insetInlineStart: "99%" }} /></div>
          </Tile>
          <Tile href={`/finance/close?month=${c.ym}`} title={t("خطوات متأخرة")} sub={t("عدّى موعدها")} num={late.length} tone={late.length ? "neg" : "pos"} />
          <Tile href={`/finance/close?month=${c.ym}`} title={t("أقصى تأخير")} sub={t("بالأيام")} num={Math.max(0, ...late.map((x) => x.late))} tone={late.length ? "neg" : "pos"} />
          <Tile href={`/finance/close?month=${c.ym}`} title={t("خطوات فيها فروق")} sub={t("تحتاج مراجعة")} num={diff.length} tone={diff.length ? "wrn" : "pos"} />
          <Tile href={`/finance/journal?status=draft&from=${cm.from}&to=${cm.to}`} title={t("قيود لم تُرحَّل")} sub={mName(cm.year, cm.month, "long")} num={c.tasks[0].state === "done" ? 0 : parseInt(c.tasks[0].note)} tone={c.tasks[0].state === "done" ? "pos" : "neg"} />
          <Tile href="/finance/reconcile" title={t("بنوك لم تُطابَق")} num={banks.length} tone={banks.length ? "neg" : "pos"} />
          <Tile cls="w2" href="/finance/close" title={t("تقدم آخر 3 أشهر")}><div style={{ marginTop: 6 }}><HBars max={100} fmt={(n) => `${n}%`} rows={close.map((x) => { const b = monthBounds(x.ym), p = Math.round((x.done / x.tasks.length) * 100); return { name: mName(b.year, b.month, "long"), parts: [{ v: p, color: p === 100 ? "#30914c" : p < 50 ? "#cc1919" : "#e78c07" }] }; })} /></div></Tile>
          <Tile href="/finance/periods" title={t("الفترات المالية")} sub={t("قفل وفتح الشهور")} icon="periods" />
        </G>
      ),
    },
    {
      key: "plan", label: t("الأصول والموازنة"),
      body: (
        <G title={t("الأصول والموازنة")}>
          <Tile href="/finance/assets" title={t("الأصول الثابتة")} sub={t("الشراء والإهلاك والبيع")} icon="assets" />
          <Tile href="/finance/budget" title={t("الموازنة")} icon="budget" />
          <Tile href="/finance/budget/analysis" title={t("الفعلي مقابل الموازنة")} icon="controlling" />
          {cap("reports.view") && <Tile href="/finance/reports/cost-centers" title={t("مراكز التكلفة")} icon="costcenter" />}
        </G>
      ),
    },
    {
      key: "rep", label: t("القوائم والتقارير"),
      body: (
        <>
          <G title={t("القوائم المالية")}>{statements}</G>
          <G title={t("التقارير")}>
            <Tile href="/finance/reports/monthly" title={t("التقرير الشهري")} icon="calendar" />
            {(cap("reports.board") || cap("reports.view")) && <Tile href="/finance/reports/board" title={t("تقرير الإدارة")} icon="board" />}
            <Tile href="/finance/reports/tax" title={t("تقرير الضريبة")} icon="sheet" />
            <Tile cls="blue" href="/finance/reports" title={t("كل التقارير")} icon="reports" />
          </G>
        </>
      ),
    },
  ];

  return (
    <div className="fx">
      <h1 className="sr-only">{t("المالية")}</h1>
      <HomeTabs tabs={tabs} />
      <div className="mt-4">{flash}</div>
      {diff.length + late.length > 0 && <p className="mt-4 text-sm mut">{t("تحتاج نظرك")}: {[...new Set([...late, ...diff])].slice(0, 3).map((x, i) => <span key={x.key}>{i > 0 && "، "}<Link href={x.href}>{x.name}</Link></span>)}</p>}
    </div>
  );
}
