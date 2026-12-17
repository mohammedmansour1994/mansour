import { getCtx } from "@/lib/auth";
import { getI18n, getTheme } from "@/lib/i18n";
import { unreadCount } from "@/lib/unread";
import { ROLE_LABELS } from "@/lib/labels";
import { buildModules } from "@/lib/nav";
import { getBranding } from "@/lib/branding";
import { Shell } from "@/components/Shell";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const ctx = await getCtx();
  const { t, lang } = await getI18n();
  const [unread, theme, branding] = await Promise.all([
    unreadCount(ctx.profile.id),
    getTheme(),
    getBranding(),
  ]);

  return (
    <Shell
      modules={buildModules(ctx, t)}
      lang={lang}
      theme={theme}
      alerts={unread ?? 0}
      brandLogo={branding.parentLogo}
      user={{ name: ctx.profile.full_name ?? ctx.profile.email ?? "", role: t(ROLE_LABELS[ctx.profile.role]) }}
      labels={{
        print: t("طباعة"),
        printedOn: t("تاريخ الطباعة"),
        brand: t("سمو ERP"),
        tagline: t("منصة إدارة موارد المؤسسة"),
        company: t("سمو العالمية لتوصيل الطلبات"),
        designer: t("محمد منصور"),
        designerRole: t("مصمم ومطوّر النظام"),
        rights: t("جميع الحقوق محفوظة"),
        by: t("تصميم وتطوير"),
        search: t("ابحث عن موظف، سائق، سيارة…"),
        signout: t("تسجيل الخروج"),
        alerts: t("الإشعارات"),
        menu: t("القائمة"),
        theme: theme === "dark" ? t("الوضع النهاري") : t("الوضع الليلي"),
        modules: t("أقسام النظام"),
        status: t("حالة النظام: يعمل بشكل طبيعي"),
        home: t("الرئيسية"),
        brandShort: t("سمو"),
        slogan1: t("توصيل أسرع."),
        slogan2: t("إدارة أذكى."),
      }}
    >
      {children}
    </Shell>
  );
}
