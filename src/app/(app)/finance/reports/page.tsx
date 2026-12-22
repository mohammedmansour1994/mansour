import Link from "next/link";
import { redirect } from "next/navigation";
import { getCtx } from "@/lib/auth";
import { getI18n } from "@/lib/i18n";
import { PageHeader } from "@/components/ui";
import { Icon } from "@/components/Icon";

type Item = { href: string; icon: string; title: string; desc: string; show: boolean };

/** One place to reach every financial report. */
export default async function ReportsHub() {
  const ctx = await getCtx();
  if (!ctx.has("reports.view") && !ctx.has("ledger.view") && !ctx.can("finance", "view")) redirect("/");
  const { t } = await getI18n();
  const fin = ctx.can("finance", "view");
  const main = [
    { href: "/finance/income-statement", icon: "income", title: t("الأرباح والخسائر"), desc: t("الإيرادات والمصروفات وصافي الربح مع مقارنة بالفترة السابقة"), show: fin },
    { href: "/finance/balance-sheet", icon: "balance", title: t("الميزانية"), desc: t("الأصول والخصوم وحقوق الملكية في تاريخ محدد"), show: fin },
    { href: "/finance/budget", icon: "budget", title: t("الموازنة"), desc: t("مقارنة المصروف الفعلي بالموازنة المعتمدة"), show: fin },
  ];
  // Kept for whoever still needs them, folded away from the three everyday reports.
  const groups: { title: string; items: Item[] }[] = [
    {
      title: t("القوائم المالية"),
      items: [
        { href: "/finance/reports/cash-flow", icon: "cashflow", title: t("قائمة التدفقات النقدية"), desc: t("النقد الداخل والخارج من التشغيل والاستثمار والتمويل"), show: ctx.has("reports.view") },
        { href: "/finance/reports/ledger", icon: "ledger", title: t("الأستاذ العام"), desc: t("كل حركة على أي حساب، والرصيد بعد كل حركة"), show: ctx.can("finance", "view") },
        { href: "/finance/reports/monthly", icon: "trend", title: t("الإيرادات والمصروفات شهر بشهر"), desc: t("كل بند على مدار السنة في جدول واحد"), show: ctx.can("finance", "view") },
        { href: "/finance/trial-balance", icon: "trial", title: t("ميزان المراجعة"), desc: t("أرصدة كل الحسابات والتحقق من التوازن"), show: ctx.can("finance", "view") },
      ],
    },
    {
      title: t("الذمم وكشوف الحساب"),
      items: [
        { href: "/finance/reports/aging", icon: "clock", title: t("تقرير أعمار الديون"), desc: t("مين متأخر، وبقاله كام يوم، وبكام"), show: ctx.can("finance", "view") },
        { href: "/finance/reports/aging?dir=purchase", icon: "payable", title: t("أعمار مستحقات الموردين"), desc: t("المستحق علينا وموعد كل مبلغ"), show: ctx.can("finance", "view") },
        { href: "/finance/ledgers", icon: "employees", title: t("كشوف حساب السائقين والموظفين"), desc: t("السلف والقروض والعهد والغرامات والخصومات لكل شخص"), show: ctx.has("ledger.view") },
        { href: "/finance/ledgers?kind=party", icon: "party", title: t("تقرير الذمم المدينة والدائنة"), desc: t("أرصدة المنصات والموردين والعملاء"), show: ctx.has("ledger.view") },
      ],
    },
    {
      title: t("الفواتير والخزينة"),
      items: [
        { href: "/finance/reports/sales", icon: "reports", title: t("تقرير المبيعات والمشتريات"), desc: t("حسب الشهر وحسب العميل أو المورد"), show: ctx.can("finance", "view") },
        { href: "/finance/reports/tax", icon: "calc", title: t("تقرير الضرائب"), desc: t("ضريبة المبيعات والمشتريات والصافي"), show: ctx.can("finance", "view") },
        { href: "/finance/treasury", icon: "bank", title: t("حركة الصندوق والبنوك"), desc: t("الداخل والخارج والرصيد لكل صندوق وبنك"), show: ctx.can("finance", "view") },
      ],
    },
    {
      title: t("دورة الصرف"),
      items: [
        { href: "/finance/requests?tab=all", icon: "request", title: t("طلبات الصرف حسب الحالة"), desc: t("المعتمدة والمعلقة والمرفوضة مع التصدير إلى Excel"), show: ctx.has("pr.view_all") || ctx.has("pr.review") || ctx.has("pr.approve") },
        { href: "/finance/vouchers", icon: "receipt", title: t("سندات الصرف والقبض"), desc: t("كل السندات المرقمة مع حالتها وقيودها"), show: ctx.has("voucher.issue") || ctx.has("ledger.view") || ctx.has("reports.view") },
      ],
    },
    {
      title: t("التحليل والإدارة"),
      items: [
        { href: "/finance/assets", icon: "assets", title: t("الأصول الثابتة والإهلاك"), desc: t("تكلفة كل أصل وإهلاكه وقيمته دلوقتي"), show: ctx.can("finance", "view") },
        { href: "/finance", icon: "finance", title: t("لوحة المالية"), desc: t("نظرة شاملة على الأداء المالي"), show: fin },
        { href: "/finance/expense", icon: "money", title: t("تسجيل مصروف / إيراد"), desc: t("مصروف أو إيراد من غير فاتورة"), show: ctx.can("finance", "create") },
        { href: "/finance/employee-txn", icon: "fine", title: t("غرامات وخصومات السائقين"), desc: t("خصم أو غرامة على حساب سائق"), show: ctx.has("je.create") },
        { href: "/finance/periods", icon: "periods", title: t("إقفال الشهور والسنة"), desc: t("قفل الحسابات بعد مراجعتها"), show: fin },
        { href: "/finance/audit", icon: "permissions", title: t("سجل العمليات المالية"), desc: t("مين عمل إيه وإمتى"), show: ctx.can("finance", "edit") },
        { href: "/finance/reports/cost-centers", icon: "costcenter", title: t("المصروفات حسب القسم ومركز التكلفة"), desc: t("أين تُصرف الأموال، وربحية كل مركز"), show: ctx.has("reports.view") },
        { href: "/finance/profitability", icon: "money", title: t("ربحية السائقين والسيارات"), desc: t("إيراد ومصروف كل سائق وسيارة ومجموعة ومنصة"), show: ctx.can("finance", "view") },
        { href: "/finance/reports/board", icon: "board", title: t("التقرير التنفيذي لمجلس الإدارة"), desc: t("ملخص الأداء المالي في صفحة واحدة قابلة للطباعة"), show: ctx.has("reports.board") || ctx.has("reports.view") },
      ],
    },
  ];
  const cards = (items: Item[]) => (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {items.filter((i) => i.show).map((i) => (
        <Link key={i.href} href={i.href} className="card rise-2 group flex items-start gap-4 p-5 transition hover:-translate-y-0.5 hover:shadow-lg">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-700 transition group-hover:bg-brand group-hover:text-white">
            <Icon name={i.icon} className="h-5 w-5" />
          </span>
          <span>
            <span className="block font-semibold text-slate-800">{i.title}</span>
            <span className="mt-0.5 block text-sm text-slate-500">{i.desc}</span>
          </span>
        </Link>
      ))}
    </div>
  );
  const more = (
    <div className="space-y-8">
      {groups.filter((g) => g.items.some((i) => i.show)).map((g) => (
        <section key={g.title}>
          <h2 className="mb-3 text-sm font-semibold text-slate-500">{g.title}</h2>
          {cards(g.items)}
        </section>
      ))}
    </div>
  );
  return (
    <div>
      <PageHeader module="finance" icon="reports" title={t("التقارير المالية")} subtitle={t("كل التقارير مرتبطة بالقيود المرحّلة، ويمكن الرجوع من أي رقم إلى مستنده")} />
      {fin && cards(main)}
      {fin ? (
        <details className="mt-8">
          <summary className="cursor-pointer text-sm font-semibold text-slate-500">{t("تقارير وشاشات أخرى")}</summary>
          <div className="mt-5">{more}</div>
        </details>
      ) : more}
    </div>
  );
}
