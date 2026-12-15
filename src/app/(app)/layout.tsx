import { getCtx } from "@/lib/auth";
import { getI18n } from "@/lib/i18n";
import { upcomingExpiries } from "@/lib/expiries";
import { ROLE_LABELS } from "@/lib/labels";
import { Shell, type NavSection } from "@/components/Shell";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const ctx = await getCtx();
  const { t, lang } = await getI18n();
  const alerts = (await upcomingExpiries(ctx, 30)).length;

  const sections: NavSection[] = [
    { title: t("الرئيسية"), items: [{ href: "/", label: t("لوحة التحكم"), icon: "dashboard" }] },
    {
      title: t("المالية والمحاسبة"),
      items: ctx.can("finance", "view")
        ? [
            { href: "/finance", label: t("لوحة المالية"), icon: "finance" },
            { href: "/finance/expense", label: t("تسجيل مصروف / إيراد"), icon: "receipt" },
            { href: "/finance/journal", label: t("القيود اليومية"), icon: "journal" },
            { href: "/finance/accounts", label: t("دليل الحسابات"), icon: "accounts" },
            { href: "/finance/trial-balance", label: t("ميزان المراجعة"), icon: "trial" },
            { href: "/finance/income-statement", label: t("قائمة الدخل"), icon: "income" },
            { href: "/finance/balance-sheet", label: t("المركز المالي"), icon: "balance" },
            { href: "/finance/profitability", label: t("ربحية السائقين والسيارات"), icon: "money" },
            { href: "/finance/budget", label: t("الموازنة"), icon: "budget" },
            { href: "/finance/periods", label: t("الفترات المالية"), icon: "periods" },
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
          ]
        : [],
    },
  ].filter((s) => s.items.length > 0);

  return (
    <Shell
      sections={sections}
      lang={lang}
      alerts={alerts}
      user={{ name: ctx.profile.full_name ?? ctx.profile.email ?? "", role: t(ROLE_LABELS[ctx.profile.role]) }}
      labels={{
        brand: t("نظام سمو"),
        tagline: t("سمو العالمية لتوصيل الطلبات"),
        search: t("ابحث عن موظف، سائق، سيارة…"),
        signout: t("تسجيل الخروج"),
        alerts: t("التنبيهات"),
        menu: t("القائمة"),
      }}
    >
      {children}
    </Shell>
  );
}
