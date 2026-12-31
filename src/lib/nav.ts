import type { Ctx } from "@/lib/auth";
import type { T } from "@/lib/i18n";

/** `keywords` are other names people search for; they are not shown. */
export type NavItem = { href: string; label: string; icon: string; keywords?: string };
export type NavSection = { title: string; items: NavItem[] };
export type NavModule = { key: string; label: string; desc: string; icon: string; color: string; sections: NavSection[] };

/** The system's workspaces. Each one has its own menu; a person only sees what their role allows. */
export function buildModules(ctx: Ctx, t: T): NavModule[] {
  const fin = ctx.can("finance", "view");
  const anyPr = ctx.has("pr.create") || ctx.has("pr.review") || ctx.has("pr.approve") || ctx.has("voucher.issue");
  const reports = fin || ctx.has("reports.view") || ctx.has("ledger.view");
  const brand = ctx.profile.role === "gm" || ctx.can("admin", "edit") || ctx.has("coa.manage");
  const when = <X,>(c: boolean, x: X[]) => (c ? x : []);

  const hrView = ctx.can("hr", "view");
  const opsView = ctx.can("operations", "view");
  const docsView = ctx.can("documents", "view");
  const hrImport = ctx.can("hr", "create") || ctx.can("hr", "edit");
  const fleetImport = ctx.can("fleet", "create") || ctx.can("fleet", "edit");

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
            { href: "/", label: t("الصفحة الرئيسية"), icon: "home", keywords: "المربعات home" },
            { href: "/dashboard", label: t("لوحة الإدارة"), icon: "dashboard", keywords: "لوحة التحكم المؤشرات dashboard" },
            { href: "/ai", label: t("المحادثات"), icon: "chat", keywords: "الموظفون الأذكياء ذكاء شات ai chat" },
            { href: "/ai/meeting", label: t("غرفة الاجتماعات"), icon: "groups", keywords: "الموظفون الأذكياء ai" },
            ...when(docsView, [{ href: "/company-file", label: t("عقود ومستندات الشركة"), icon: "companies", keywords: "عقد رخصة عقود الشركة" }]),
            { href: "/notifications", label: t("الإشعارات"), icon: "bell", keywords: "إشعارات السائقين" },
            { href: "/search", label: t("البحث"), icon: "search" },
          ],
        },
      ],
    },
    {
      key: "hr",
      label: t("الموارد البشرية"),
      desc: t("الموظفون والرواتب والإجازات والخصومات"),
      icon: "employees",
      color: "#c026d3",
      sections: [
        {
          title: t("الموظفون"),
          items: when(hrView, [
            { href: "/employees", label: t("الموظفون والسائقون"), icon: "employees" },
            ...when(ctx.can("hr", "create"), [{ href: "/employees/new", label: t("إضافة موظف / سائق"), icon: "plus" }]),
            ...when(hrImport, [
              { href: "/import?kind=employees", label: t("استيراد من Excel"), icon: "sheet", keywords: "موظفين" },
              { href: "/import?kind=manpower", label: t("كشف العمالة"), icon: "documents" },
            ]),
          ]),
        },
        {
          title: t("المتابعة والرواتب"),
          items: [
            ...when(hrView, [{ href: "/fines", label: t("المخالفات المرورية"), icon: "fine", keywords: "غرامات مخالفة" }]),
            ...when(hrView && opsView, [{ href: "/operations/performance?from=hr", label: t("متابعة الأداء"), icon: "perf", keywords: "أداء السائقين" }]),
            ...when(ctx.has("je.create"), [{ href: "/finance/employee-txn?type=deduction", label: t("الخصومات"), icon: "money", keywords: "غرامات خصم سلفة" }]),
            ...when(hrView, [
              { href: "/employees?view=leave", label: t("الإجازات"), icon: "calendar", keywords: "إجازة رصيد" },
              { href: "/payroll", label: t("الرواتب الشهرية"), icon: "wallet", keywords: "راتب معاشات" },
              { href: "/payroll/policy", label: t("سياسة الرواتب"), icon: "budget", keywords: "طريقة حساب راتب السائق تارجت سعر الطلب ستاك دبل أوردر" },
            ]),
          ],
        },
      ],
    },
    {
      key: "gov",
      label: t("العلاقات الحكومية"),
      desc: t("الإقامات والمستندات الرسمية"),
      icon: "balance",
      color: "#0284c7",
      sections: [
        {
          title: t("العلاقات الحكومية"),
          items: [
            ...when(hrView, [{ href: "/employees?view=residency", label: t("تجديد الإقامات"), icon: "periods", keywords: "إقامة انتهاء" }]),
            ...when(docsView, [{ href: "/documents", label: t("المستندات وتواريخ الانتهاء"), icon: "documents" }]),
          ],
        },
      ],
    },
    {
      key: "operations",
      label: t("العمليات"),
      desc: t("السجل اليومي وتسليم الكاش والأداء"),
      icon: "route",
      color: "#ea580c",
      sections: [
        {
          title: t("العمليات"),
          items: [
            ...when(opsView, [
              { href: "/operations/daily", label: t("أوقات العمل والسجل اليومي"), icon: "clock", keywords: "ساعات التشغيل طلبات" },
              { href: "/operations/performance", label: t("تقييم السائقين وأداء الفريق"), icon: "income", keywords: "أداء السائقين والراتب المتوقع" },
              { href: "/operations/report", label: t("التقارير اليومية والمبيعات النقدية"), icon: "receipt", keywords: "تسليم الكاش التقرير اليومي" },
              { href: "/groups", label: t("المجموعات والمشرفون"), icon: "groups", keywords: "فريق مشرف" },
            ]),
            ...when(docsView, [{ href: "/documents?expiring=1", label: t("تنبيهات الانتهاء"), icon: "bell", keywords: "التنبيهات مستندات منتهية" }]),
          ],
        },
      ],
    },
    {
      key: "fleet",
      label: t("الأسطول"),
      desc: t("السائقون والسيارات والتسليم والاستلام"),
      icon: "vehicles",
      color: "#0d9488",
      sections: [
        {
          title: t("الأسطول"),
          items: [
            ...when(hrView, [{ href: "/employees?type=driver", label: t("السائقون"), icon: "employees", keywords: "سائق" }]),
            ...when(ctx.can("fleet", "view"), [
              { href: "/vehicles", label: t("المركبات"), icon: "vehicles", keywords: "السيارات سيارة" },
              ...when(ctx.can("fleet", "create"), [{ href: "/vehicles/new", label: t("إضافة سيارة"), icon: "plus", keywords: "مركبة" }]),
              ...when(fleetImport, [{ href: "/import?kind=vehicles", label: t("استيراد من Excel"), icon: "sheet", keywords: "سيارات مركبات" }]),
            ]),
          ],
        },
      ],
    },
    {
      key: "finance",
      label: t("المحاسبة"),
      desc: t("دورة الصرف، المحاسبة، الذمم والتقارير"),
      icon: "finance",
      color: "#059669",
      sections: [
        // Kept short on purpose: invoice, then pay or collect, and the entry is recorded by itself.
        // The other finance screens are reached from the folded list at the end of the reports page.
        {
          title: t("الشغل اليومي"),
          items: [
            ...when(fin, [
              { href: "/finance", label: t("كل شاشات المالية"), icon: "apps", keywords: "لوحة المالية" },
              { href: "/finance/customers", label: t("العملاء"), icon: "receivable" },
              { href: "/finance/suppliers", label: t("الموردون"), icon: "payable" },
              { href: "/finance/invoices", label: t("الفواتير"), icon: "documents" },
              ...when(ctx.can("finance", "create"), [{ href: "/finance/expense", label: t("تسجيل مصروف / إيراد"), icon: "money" }]),
              { href: "/finance/treasury", label: t("الخزينة والبنوك"), icon: "wallet", keywords: "تحويل بين الحسابات إيداع" },
              { href: "/finance/reconcile", label: t("التسوية البنكية"), icon: "bank", keywords: "كشف حساب البنك مطابقة" },
              { href: "/finance/journal", label: t("القيود اليومية"), icon: "journal" },
              { href: "/finance/accounts", label: t("دليل الحسابات والبنوك"), icon: "accounts" },
            ]),
            ...when(anyPr, [{ href: "/finance/requests", label: t("طلبات الصرف"), icon: "request" }]),
            ...when(ctx.has("voucher.issue") || ctx.has("ledger.view") || ctx.has("reports.view"), [
              { href: "/finance/vouchers", label: t("سندات الصرف والقبض"), icon: "receipt" },
            ]),
            ...when(!fin && ctx.has("ledger.view"), [{ href: "/finance/ledgers", label: t("الذمم وكشوف الحساب"), icon: "wallet" }]),
            ...when(!fin && ctx.has("pr.create"), [{ href: "/finance/parties", label: t("العملاء والموردون"), icon: "party" }]),
          ],
        },
        {
          title: t("التقارير"),
          items: [
            ...when(fin, [
              { href: "/finance/statements", label: t("القوائم المالية"), icon: "reports", keywords: "مقارنة شلال تعليقات" },
              { href: "/finance/gl", label: t("نظرة عامة على الأستاذ العام"), icon: "ledger" },
              { href: "/finance/ar", label: t("نظرة عامة على العملاء"), icon: "receivable" },
              { href: "/finance/ap", label: t("نظرة عامة على الموردين"), icon: "payable" },
              { href: "/finance/close", label: t("إقفال الشهر"), icon: "periods" },
              { href: "/finance/analyzer", label: t("محلل القيود"), icon: "calc" },
              { href: "/finance/income-statement", label: t("الأرباح والخسائر"), icon: "income" },
              { href: "/finance/balance-sheet", label: t("الميزانية"), icon: "balance" },
              { href: "/finance/budget", label: t("الموازنة"), icon: "budget" },
            ]),
            ...when(reports, [{ href: "/finance/reports", label: t("كل التقارير"), icon: "reports" }]),
          ],
        },
      ],
    },
    {
      key: "admin",
      label: t("الإعدادات"),
      desc: t("الشركات والمستخدمون والصلاحيات والهوية"),
      icon: "permissions",
      color: "#d97706",
      sections: [
        {
          title: t("الإعدادات"),
          items: [
            { href: "/settings", label: t("كل الإعدادات"), icon: "settings", keywords: "اللغة المظهر" },
            ...when(ctx.can("admin", "view"), [
              { href: "/companies", label: t("الشركات"), icon: "companies" },
              { href: "/users", label: t("المستخدمون"), icon: "users" },
              { href: "/settings/permissions", label: t("الصلاحيات"), icon: "permissions" },
              { href: "/settings/alerts", label: t("تنبيهات الانتهاء بالإيميل"), icon: "bell" },
            ]),
            ...when(ctx.has("users.manage") || ctx.can("admin", "view"), [{ href: "/settings/capabilities", label: t("الصلاحيات المالية"), icon: "permissions" }]),
            ...when(brand, [{ href: "/settings/branding", label: t("الهوية والشعارات"), icon: "palette" }]),
            ...when(hrImport || fleetImport, [{ href: "/import", label: t("استيراد Excel"), icon: "sheet" }]),
          ],
        },
      ],
    },
  ];
  return modules
    .map((m) => ({ ...m, sections: m.sections.filter((s) => s.items.length > 0) }))
    .filter((m) => m.sections.length > 0);
}

/** Arabic spelling variants (أ/ا, ة/ه, ى/ي), diacritics and letter case do not matter when searching. */
function fold(s: string) {
  return s.toLowerCase().replace(/[\u064B-\u0652\u0640]/g, "").replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").trim();
}

/** The screens of the menu whose name, section or other names contain every word of the search. */
export function findScreens(modules: NavModule[], q: string) {
  const words = fold(q).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  return modules.flatMap((m) =>
    m.sections.flatMap((s) =>
      s.items
        .filter((i) => {
          const text = fold(`${i.label} ${i.keywords ?? ""} ${m.label}`);
          return words.every((w) => text.includes(w));
        })
        .map((i) => ({ ...i, module: m.label })),
    ),
  );
}
