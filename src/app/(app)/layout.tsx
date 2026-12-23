import { paysDirectly } from "@/lib/spend";
import { getCtx } from "@/lib/auth";
import { getI18n, getTheme } from "@/lib/i18n";
import { unreadCount } from "@/lib/unread";
import { ROLE_LABELS } from "@/lib/labels";
import { buildModules } from "@/lib/nav";
import { getBranding } from "@/lib/branding";
import { splitCompanyName } from "@/lib/company-brand";
import { Shell, type SideItem } from "@/components/Shell";
import { createClient } from "@/lib/supabase/server";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const ctx = await getCtx();
  const { t, lang } = await getI18n();
  // requests waiting for this person's step: the red badge on "Approvals"
  const wantStatus = [...(ctx.has("pr.review") ? ["submitted"] : []), ...(ctx.has("pr.approve") ? ["reviewed"] : []), ...(ctx.has("voucher.issue") ? ["approved"] : [])];
  const [unread, theme, branding, pending] = await Promise.all([
    unreadCount(ctx.profile.id),
    getTheme(),
    getBranding(),
    wantStatus.length
      ? createClient()
          .then((sb) => {
            const q = sb.from("payment_requests").select("id", { count: "exact", head: true }).in("status", wantStatus);
            return ctx.profile.role === "gm" ? q : q.neq("requested_by", ctx.profile.id);
          })
          .then((r) => r.count ?? 0)
      : Promise.resolve(0),
  ]);
  const fin = ctx.can("finance", "view");
  const anyPr = ctx.has("pr.create") || ctx.has("pr.review") || ctx.has("pr.approve") || ctx.has("voucher.issue");
  const reports = fin || ctx.has("reports.view") || ctx.has("ledger.view");
  const when = (c: boolean, x: SideItem[]) => (c ? x : []);
  // The side menu, in the order of the reference design; each entry opens the matching part of the system.
  const side: SideItem[] = [
    { href: "/", label: t("الرئيسية"), icon: "home", match: ["/"] },
    { href: "/ai", label: t("الموظفون الأذكياء"), icon: "ai", match: ["/ai"] },
    ...when(fin, [
      { href: "/finance", label: t("المالية"), icon: "calc", chevron: true, match: ["/finance/expense", "/finance/periods", "/finance/income-statement", "/finance/balance-sheet", "/finance/trial-balance", "/finance/profitability", "/finance/employee-txn", "/finance/assets"] },
      { href: "/finance/budget", label: t("الرقابة والموازنة"), icon: "controlling", chevron: true, match: ["/finance/budget"] },
    ]),
    ...when(ctx.has("voucher.issue") || ctx.has("ledger.view") || ctx.has("reports.view"), [{ href: "/finance/vouchers", label: t("الحسابات الدائنة"), icon: "payable", match: ["/finance/vouchers", "/finance/parties", "/finance/invoices", "/finance/customers", "/finance/suppliers"] }]),
    ...when(ctx.has("ledger.view"), [{ href: "/finance/ledgers", label: t("الذمم المدينة"), icon: "receivable", match: ["/finance/ledgers"] }]),
    ...when(fin, [
      { href: "/finance/accounts", label: t("المحاسبة البنكية"), icon: "bank", match: ["/finance/accounts"] },
      { href: "/finance/journal", label: t("دفتر الأستاذ العام"), icon: "ledger", match: ["/finance/journal"] },
    ]),
    ...when(ctx.can("fleet", "view"), [{ href: "/vehicles", label: t("محاسبة الأصول"), icon: "assets", match: ["/vehicles"] }]),
    ...when(ctx.has("reports.view"), [{ href: "/finance/reports/cash-flow", label: t("إدارة النقد"), icon: "cash", match: ["/finance/reports/cash-flow"] }]),
    ...when(ctx.can("hr", "view") || ctx.can("documents", "view"), [{ href: ctx.can("hr", "view") ? "/employees" : "/documents", label: t("الموارد البشرية"), icon: "employees", match: ["/employees", "/payroll", "/fines", "/company-file", "/documents"] }]),
    ...when(anyPr, [{ href: "/finance/requests", label: t("المشتريات"), icon: "cart", match: ["/finance/requests/new"] }]),
    ...when(ctx.can("operations", "view"), [{ href: "/operations/daily", label: t("المبيعات والتوزيع"), icon: "truck", match: ["/operations", "/groups"] }]),
    ...when(reports, [{ href: "/finance/reports", label: t("التقارير والتحليلات"), icon: "reports", match: ["/finance/reports"] }]),
    ...when(anyPr, [{ href: `/finance/requests?tab=${paysDirectly(ctx) ? "pay" : ctx.has("pr.review") ? "review" : ctx.has("pr.approve") ? "approve" : ctx.has("voucher.issue") ? "pay" : "all"}`, label: t("الموافقات"), icon: "approve", badge: pending, match: ["/finance/requests"] }]),
    { href: "/settings", label: t("الإعدادات"), icon: "settings", match: ["/settings", "/users", "/companies", "/import", "/notifications", "/search"] },
  ];

  const companyName = ctx.company ? (lang === "en" ? ctx.company.name_en || ctx.company.name : ctx.company.name) : t("شركة منصور");
  const [shortName, activity] = splitCompanyName(companyName);

  return (
    <Shell
      modules={buildModules(ctx, t)}
      side={side}
      lang={lang}
      theme={theme}
      alerts={unread ?? 0}
      brandLogo={(ctx.company ? branding.companyLogo.get(ctx.company.id) : null) ?? (ctx.company?.is_parent === false ? null : branding.parentLogo)}
      company={{ name: shortName, sub: activity, color: (ctx.company && branding.companyColor.get(ctx.company.id)) || "#1e3a8a", canSwitch: ctx.allCompanies.length > 1 }}
      user={{ name: ctx.profile.full_name ?? ctx.profile.email ?? "", role: t(ROLE_LABELS[ctx.profile.role]) }}
      labels={{
        print: t("طباعة"),
        printedOn: t("تاريخ الطباعة"),
        brand: companyName,
        switchCompany: t("تغيير الشركة"),
        tagline: t("منصة إدارة موارد المؤسسة"),
        designer: t("محمد منصور"),
        designerRole: t("مصمم ومطوّر النظام"),
        rights: t("جميع الحقوق محفوظة"),
        by: t("تصميم وتطوير"),
        search: t("ابحث في النظام…"),
        chat: t("طلبات الصرف"),
        help: t("المساعدة والإعدادات"),
        lang: lang === "en" ? "العربية" : "English",
        signout: t("تسجيل الخروج"),
        password: t("تغيير كلمة المرور"),
        alerts: t("الإشعارات"),
        menu: t("القائمة"),
        theme: theme === "dark" ? t("الوضع النهاري") : t("الوضع الليلي"),
        modules: t("أقسام النظام"),
        status: t("حالة النظام: يعمل بشكل طبيعي"),
        home: t("الرئيسية"),
        brandShort: shortName,
        slogan1: t("توصيل أسرع."),
        slogan2: t("إدارة أذكى."),
        brandTag: t("الأفضل في التوصيل"),
      }}
    >
      {children}
    </Shell>
  );
}
