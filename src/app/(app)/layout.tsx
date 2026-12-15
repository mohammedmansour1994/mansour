import { getCtx } from "@/lib/auth";
import { getI18n, getTheme } from "@/lib/i18n";
import { createClient } from "@/lib/supabase/server";
import { ROLE_LABELS } from "@/lib/labels";
import { Shell, type NavSection } from "@/components/Shell";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const ctx = await getCtx();
  const { t, lang } = await getI18n();
  const supabase = await createClient();
  const [{ count: unread }, theme] = await Promise.all([
    supabase.from("notifications").select("id", { count: "exact", head: true }).eq("user_id", ctx.profile.id).is("read_at", null),
    getTheme(),
  ]);
  const fin = ctx.can("finance", "view");
  const anyPr = ctx.has("pr.create") || ctx.has("pr.review") || ctx.has("pr.approve") || ctx.has("voucher.issue");
  const anyReports = fin || ctx.has("reports.view") || ctx.has("ledger.view");

  const sections: NavSection[] = [
    { title: t("الرئيسية"), items: [{ href: "/", label: t("لوحة التحكم"), icon: "dashboard" }] },
    {
      title: t("دورة الصرف"),
      items: [
        ...(anyPr ? [{ href: "/finance/requests", label: t("طلبات الصرف"), icon: "request" }] : []),
        ...(ctx.has("voucher.issue") || ctx.has("ledger.view") || ctx.has("reports.view")
          ? [{ href: "/finance/vouchers", label: t("سندات الصرف والقبض"), icon: "receipt" }]
          : []),
        ...(ctx.has("ledger.view") ? [{ href: "/finance/ledgers", label: t("الذمم وكشوف الحساب"), icon: "wallet" }] : []),
        ...(ctx.has("je.create") ? [{ href: "/finance/employee-txn", label: t("غرامات وخصومات السائقين"), icon: "fine" }] : []),
        ...(fin || ctx.has("pr.create") ? [{ href: "/finance/parties", label: t("الموردون والمنصات"), icon: "party" }] : []),
      ],
    },
    {
      title: t("المالية والمحاسبة"),
      items: [
        ...(fin
          ? [
              { href: "/finance", label: t("لوحة المالية"), icon: "finance" },
              { href: "/finance/expense", label: t("تسجيل مصروف / إيراد"), icon: "money" },
              { href: "/finance/journal", label: t("القيود اليومية"), icon: "journal" },
              { href: "/finance/accounts", label: t("دليل الحسابات"), icon: "accounts" },
              { href: "/finance/budget", label: t("الموازنة"), icon: "budget" },
              { href: "/finance/periods", label: t("الفترات المالية"), icon: "periods" },
            ]
          : []),
      ],
    },
    {
      title: t("التقارير"),
      items: anyReports
        ? [
            { href: "/finance/reports", label: t("كل التقارير"), icon: "reports" },
            ...(fin
              ? [
                  { href: "/finance/income-statement", label: t("قائمة الدخل"), icon: "income" },
                  { href: "/finance/balance-sheet", label: t("المركز المالي"), icon: "balance" },
                  { href: "/finance/trial-balance", label: t("ميزان المراجعة"), icon: "trial" },
                  { href: "/finance/profitability", label: t("ربحية السائقين والسيارات"), icon: "costcenter" },
                ]
              : []),
            ...(ctx.has("reports.view") ? [{ href: "/finance/reports/cash-flow", label: t("التدفقات النقدية"), icon: "cashflow" }] : []),
            ...(ctx.has("reports.board") || ctx.has("reports.view") ? [{ href: "/finance/reports/board", label: t("تقرير مجلس الإدارة"), icon: "board" }] : []),
          ]
        : [],
    },
    {
      title: t("التشغيل والموارد"),
      items: [
        ...(ctx.can("hr", "view") ? [{ href: "/employees", label: t("الموظفون والسائقون"), icon: "employees" }] : []),
        ...(ctx.can("operations", "view") ? [{ href: "/groups", label: t("المجموعات والمشرفون"), icon: "groups" }] : []),
        ...(ctx.can("fleet", "view") ? [{ href: "/vehicles", label: t("الأسطول"), icon: "vehicles" }] : []),
        ...(ctx.can("documents", "view") ? [{ href: "/documents", label: t("المستندات"), icon: "documents" }] : []),
      ],
    },
    {
      title: t("الإدارة"),
      items: ctx.can("admin", "view")
        ? [
            { href: "/companies", label: t("الشركات"), icon: "companies" },
            { href: "/users", label: t("المستخدمون"), icon: "users" },
            { href: "/settings/permissions", label: t("الصلاحيات"), icon: "permissions" },
            { href: "/settings/capabilities", label: t("الصلاحيات المالية"), icon: "permissions" },
          ]
        : ctx.has("users.manage")
          ? [{ href: "/settings/capabilities", label: t("الصلاحيات المالية"), icon: "permissions" }]
          : [],
    },
  ].filter((s) => s.items.length > 0);

  return (
    <Shell
      sections={sections}
      lang={lang}
      theme={theme}
      alerts={unread ?? 0}
      user={{ name: ctx.profile.full_name ?? ctx.profile.email ?? "", role: t(ROLE_LABELS[ctx.profile.role]) }}
      labels={{
        brand: t("نظام سمو"),
        tagline: t("سمو العالمية لتوصيل الطلبات"),
        search: t("ابحث عن موظف، سائق، سيارة…"),
        signout: t("تسجيل الخروج"),
        alerts: t("التنبيهات"),
        menu: t("القائمة"),
        theme: theme === "dark" ? t("الوضع النهاري") : t("الوضع الليلي"),
      }}
    >
      {children}
    </Shell>
  );
}
