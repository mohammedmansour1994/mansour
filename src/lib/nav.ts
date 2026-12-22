import type { Ctx } from "@/lib/auth";
import type { T } from "@/lib/i18n";

export type NavItem = { href: string; label: string; icon: string };
/** `more` sections stay folded until opened, so the everyday pages stand out. */
export type NavSection = { title: string; items: NavItem[]; more?: boolean };
export type NavModule = { key: string; label: string; desc: string; icon: string; color: string; sections: NavSection[] };

/** The system's workspaces. Each one has its own menu; a person only sees what their role allows. */
export function buildModules(ctx: Ctx, t: T): NavModule[] {
  const fin = ctx.can("finance", "view");
  const anyPr = ctx.has("pr.create") || ctx.has("pr.review") || ctx.has("pr.approve") || ctx.has("voucher.issue");
  const reports = fin || ctx.has("reports.view") || ctx.has("ledger.view");
  const brand = ctx.profile.role === "gm" || ctx.can("admin", "edit") || ctx.has("coa.manage");
  const when = <X,>(c: boolean, x: X[]) => (c ? x : []);

  const modules: NavModule[] = [
    {
      key: "home",
      label: t("الرئيسية"),
      desc: t("نظرة شاملة على الشركة"),
      icon: "dashboard",
      color: "#4f46e5",
      sections: [
        {
          title: t("الرئيسية"),
          items: [
            { href: "/", label: t("لوحة التحكم"), icon: "dashboard" },
            { href: "/notifications", label: t("الإشعارات"), icon: "bell" },
            { href: "/ai", label: t("الموظفون الأذكياء"), icon: "ai" },
            { href: "/ai/meeting", label: t("غرفة الاجتماعات"), icon: "groups" },
            { href: "/search", label: t("البحث"), icon: "search" },
            { href: "/settings", label: t("الإعدادات"), icon: "settings" },
            ...when(
              ctx.can("hr", "create") || ctx.can("hr", "edit") || ctx.can("fleet", "create") || ctx.can("fleet", "edit"),
              [{ href: "/import", label: t("استيراد Excel"), icon: "sheet" }],
            ),
          ],
        },
      ],
    },
    {
      key: "finance",
      label: t("الإدارة المالية"),
      desc: t("دورة الصرف، المحاسبة، الذمم والتقارير"),
      icon: "finance",
      color: "#059669",
      sections: [
        {
          title: t("الشغل اليومي"),
          items: [
            ...when(fin, [
              { href: "/finance/customers", label: t("العملاء"), icon: "receivable" },
              { href: "/finance/suppliers", label: t("الموردون"), icon: "payable" },
              { href: "/finance/treasury", label: t("الخزينة والبنوك"), icon: "bank" },
              { href: "/finance/invoices", label: t("أرشيف الفواتير"), icon: "documents" },
              { href: "/finance/accounts", label: t("دليل الحسابات والبنوك"), icon: "accounts" },
            ]),
            ...when(anyPr, [{ href: "/finance/requests", label: t("طلبات الصرف"), icon: "request" }]),
          ],
        },
        {
          title: t("تفاصيل المحاسبة"),
          more: true,
          items: [
            ...when(fin, [{ href: "/finance", label: t("لوحة المالية"), icon: "finance" }]),
            ...when(ctx.has("voucher.issue") || ctx.has("ledger.view") || ctx.has("reports.view"), [
              { href: "/finance/vouchers", label: t("سندات الصرف والقبض"), icon: "receipt" },
            ]),
            ...when(ctx.has("ledger.view"), [{ href: "/finance/ledgers", label: t("الذمم وكشوف الحساب"), icon: "wallet" }]),
            ...when(ctx.has("je.create"), [{ href: "/finance/employee-txn", label: t("غرامات وخصومات السائقين"), icon: "fine" }]),
            ...when(!fin && ctx.has("pr.create"), [{ href: "/finance/parties", label: t("العملاء والموردون"), icon: "party" }]),
            ...when(fin, [
              { href: "/finance/expense", label: t("تسجيل مصروف / إيراد"), icon: "money" },
              { href: "/finance/journal", label: t("القيود اليومية"), icon: "journal" },
              { href: "/finance/assets", label: t("الأصول الثابتة والإهلاك"), icon: "assets" },
              { href: "/finance/budget", label: t("الموازنة"), icon: "budget" },
              { href: "/finance/budget/analysis", label: t("الموازنة المتوقعة والانحراف"), icon: "costcenter" },
              { href: "/finance/periods", label: t("إقفال الشهور والسنة"), icon: "periods" },
            ]),
            ...when(ctx.can("finance", "edit"), [{ href: "/finance/audit", label: t("سجل العمليات المالية"), icon: "permissions" }]),
          ],
        },
        {
          title: t("التقارير"),
          more: true,
          items: when(reports, [
            { href: "/finance/reports", label: t("كل التقارير"), icon: "reports" },
            ...when(fin, [
              { href: "/finance/income-statement", label: t("قائمة الدخل"), icon: "income" },
              { href: "/finance/balance-sheet", label: t("المركز المالي"), icon: "balance" },
              { href: "/finance/trial-balance", label: t("ميزان المراجعة"), icon: "trial" },
              { href: "/finance/reports/ledger", label: t("الأستاذ العام"), icon: "ledger" },
              { href: "/finance/reports/aging", label: t("أعمار الديون"), icon: "clock" },
              { href: "/finance/profitability", label: t("ربحية السائقين والسيارات"), icon: "costcenter" },
            ]),
            ...when(ctx.has("reports.view"), [{ href: "/finance/reports/cash-flow", label: t("التدفقات النقدية"), icon: "cashflow" }]),
            ...when(ctx.has("reports.board") || ctx.has("reports.view"), [{ href: "/finance/reports/board", label: t("تقرير مجلس الإدارة"), icon: "board" }]),
          ]),
        },
      ],
    },
    {
      key: "hr",
      label: t("الموارد البشرية"),
      desc: t("الموظفون والرواتب والإجازات والمستندات"),
      icon: "employees",
      color: "#c026d3",
      sections: [
        {
          title: t("الموارد البشرية"),
          items: when(ctx.can("hr", "view"), [
            { href: "/employees", label: t("الموظفون والسائقون"), icon: "employees" },
            { href: "/payroll", label: t("الرواتب الشهرية"), icon: "wallet" },
            ...when(ctx.can("hr", "create"), [{ href: "/employees/new", label: t("إضافة موظف / سائق"), icon: "plus" }]),
            ...when(ctx.can("hr", "create") || ctx.can("hr", "edit"), [
              { href: "/import?kind=employees", label: t("استيراد من Excel"), icon: "sheet" },
              { href: "/import?kind=manpower", label: t("كشف العمالة"), icon: "documents" },
            ]),
          ]),
        },
        {
          title: t("المستندات"),
          items: when(ctx.can("documents", "view"), [
            { href: "/company-file", label: t("مستندات الشركة"), icon: "companies" },
            { href: "/documents", label: t("المستندات وتواريخ الانتهاء"), icon: "documents" },
          ]),
        },
      ],
    },
    {
      key: "operations",
      label: t("التشغيل"),
      desc: t("السجل اليومي وتسليم الكاش والأداء"),
      icon: "route",
      color: "#ea580c",
      sections: [
        {
          title: t("التشغيل"),
          items: when(ctx.can("operations", "view"), [
            { href: "/operations/daily", label: t("السجل اليومي"), icon: "route" },
            { href: "/operations/report", label: t("التقرير اليومي وتسليم الكاش"), icon: "receipt" },
            { href: "/operations/performance", label: t("أداء السائقين والراتب المتوقع"), icon: "income" },
            { href: "/groups", label: t("المجموعات والمشرفون"), icon: "groups" },
          ]),
        },
      ],
    },
    {
      key: "fleet",
      label: t("الأسطول"),
      desc: t("السيارات والتسليم والاستلام"),
      icon: "vehicles",
      color: "#0d9488",
      sections: [
        {
          title: t("الأسطول"),
          items: when(ctx.can("fleet", "view"), [
            { href: "/vehicles", label: t("السيارات"), icon: "vehicles" },
            ...when(ctx.can("fleet", "create"), [{ href: "/vehicles/new", label: t("إضافة سيارة"), icon: "plus" }]),
            ...when(ctx.can("fleet", "create") || ctx.can("fleet", "edit"), [{ href: "/import?kind=vehicles", label: t("استيراد من Excel"), icon: "sheet" }]),
          ]),
        },
      ],
    },
    {
      key: "admin",
      label: t("الإدارة والإعدادات"),
      desc: t("الشركات والمستخدمون والصلاحيات والهوية"),
      icon: "permissions",
      color: "#d97706",
      sections: [
        {
          title: t("الإدارة"),
          items: [
            ...when(ctx.can("admin", "view"), [
              { href: "/companies", label: t("الشركات"), icon: "companies" },
              { href: "/users", label: t("المستخدمون"), icon: "users" },
              { href: "/settings/permissions", label: t("الصلاحيات"), icon: "permissions" },
              { href: "/settings/alerts", label: t("تنبيهات الانتهاء بالإيميل"), icon: "bell" },
            ]),
            ...when(ctx.has("users.manage") || ctx.can("admin", "view"), [{ href: "/settings/capabilities", label: t("الصلاحيات المالية"), icon: "permissions" }]),
            ...when(brand, [{ href: "/settings/branding", label: t("الهوية والشعارات"), icon: "palette" }]),
          ],
        },
      ],
    },
  ];
  return modules
    .map((m) => ({ ...m, sections: m.sections.filter((s) => s.items.length > 0) }))
    .filter((m) => m.sections.length > 0);
}
