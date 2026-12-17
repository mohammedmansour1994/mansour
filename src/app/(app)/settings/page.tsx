import Link from "next/link";
import { getCtx } from "@/lib/auth";
import { getI18n, getTheme } from "@/lib/i18n";
import { PageHeader } from "@/components/ui";
import { Icon } from "@/components/Icon";

/** One place for every setting: personal (language, look) and, for managers, the company-wide ones. */
export default async function SettingsPage() {
  const ctx = await getCtx();
  const { t, lang } = await getI18n();
  const theme = await getTheme();
  const brand = ctx.profile.role === "gm" || ctx.can("admin", "edit") || ctx.has("coa.manage");
  const tiles: { href: string; icon: string; title: string; desc: string; color: string; show: boolean }[] = [
    { href: `/lang?to=${lang === "en" ? "ar" : "en"}&back=/settings`, icon: "lang", title: t("اللغة"), desc: lang === "en" ? "التبديل إلى العربية" : "Switch to English", color: "#1a73e8", show: true },
    { href: `/theme?to=${theme === "dark" ? "light" : "dark"}&back=/settings`, icon: theme === "dark" ? "sun" : "moon", title: t("المظهر"), desc: theme === "dark" ? t("الوضع النهاري") : t("الوضع الليلي"), color: "#0f3576", show: true },
    { href: "/settings/branding", icon: "palette", title: t("الهوية والشعارات"), desc: t("شعار الشركة وشعارات طلبات وكيتا والألوان"), color: "#c026d3", show: brand },
    { href: "/settings/alerts", icon: "bell", title: t("تنبيهات الانتهاء بالإيميل"), desc: t("من يستلم التنبيهات ورسالة تجربة"), color: "#e11d48", show: ctx.can("admin", "view") },
    { href: "/users", icon: "users", title: t("المستخدمون"), desc: t("إضافة مستخدم وتحديد دوره"), color: "#0d9488", show: ctx.can("admin", "view") },
    { href: "/settings/permissions", icon: "permissions", title: t("الصلاحيات"), desc: t("ما يراه ويفعله كل دور"), color: "#d97706", show: ctx.can("admin", "view") },
    { href: "/settings/capabilities", icon: "permissions", title: t("الصلاحيات المالية"), desc: t("المراجعة والاعتماد والصرف"), color: "#059669", show: ctx.has("users.manage") || ctx.can("admin", "view") },
    { href: "/companies", icon: "companies", title: t("الشركات"), desc: t("بيانات الشركة والفروع"), color: "#4f46e5", show: ctx.can("admin", "view") },
    { href: "/company-file", icon: "documents", title: t("مستندات الشركة"), desc: t("الرخصة والعقود وتواريخ الانتهاء"), color: "#ea580c", show: ctx.can("documents", "view") },
    { href: "/import", icon: "sheet", title: t("استيراد Excel"), desc: t("رفع ملفات الموظفين والسيارات"), color: "#16a34a", show: ctx.can("hr", "create") || ctx.can("fleet", "create") },
  ];
  return (
    <div>
      <PageHeader module="admin" icon="settings" title={t("الإعدادات")} subtitle={t("اللغة والمظهر والشعارات والتنبيهات والصلاحيات")} />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {tiles.filter((x) => x.show).map((x) => {
          // language and look are switched by a plain link (no prefetch, which would flip the setting)
          const Tag = x.href.startsWith("/lang") || x.href.startsWith("/theme") ? "a" : Link;
          return (
          <Tag key={x.href} href={x.href} className="card flex items-center gap-4 p-5">
            <span className="grid h-14 w-14 shrink-0 place-items-center rounded-full" style={{ background: `${x.color}1a`, color: x.color }}>
              <Icon name={x.icon} className="h-7 w-7" />
            </span>
            <span className="min-w-0">
              <span className="block text-[16px] font-bold text-slate-900">{x.title}</span>
              <span className="block text-[13px] text-slate-500">{x.desc}</span>
            </span>
          </Tag>
          );
        })}
      </div>
    </div>
  );
}
