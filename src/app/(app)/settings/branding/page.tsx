import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getCtx } from "@/lib/auth";
import { getI18n } from "@/lib/i18n";
import { logoUrl } from "@/lib/branding";
import { builtInColor, builtInLogo } from "@/lib/company-brand";
import { sp1 } from "@/lib/gl";
import { Card, Flash, PageHeader, inputCls } from "@/components/ui";
import { SubmitButton } from "@/components/SubmitButton";
import { PartnerLogo } from "@/components/PartnerLogo";
import { Logo } from "@/components/Logo";
import { saveCompanyBrand, savePartner } from "./actions";

const fileCls = "text-sm file:me-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-2 file:text-sm";

/** Upload the company logos and the platform / partner logos shown across the system. */
export default async function BrandingPage({ searchParams }: PageProps<"/settings/branding">) {
  const ctx = await getCtx();
  if (!(ctx.profile.role === "gm" || ctx.can("admin", "edit") || ctx.has("coa.manage"))) redirect("/");
  const sp = await searchParams;
  const { t, lang } = await getI18n();
  const supabase = await createClient();
  const [{ data: companies }, { data: partners }] = await Promise.all([
    supabase.from("companies").select("id, name, name_en, is_parent, logo_path, brand_color").order("is_parent", { ascending: false }),
    supabase.from("parties").select("id, code, name, name_en, logo_path, brand_color, show_on_login").eq("kind", "platform").order("name"),
  ]);

  return (
    <div>
      <PageHeader module="admin" icon="companies" title={t("الهوية والشعارات")} subtitle={t("شعار كل شركة وشعار كل منصة أو شريك، ويظهر في القائمة والسندات والتقارير وصفحة الدخول")} />
      <Flash ok={sp1(sp, "ok") || undefined} error={sp1(sp, "error") || undefined} />

      <h2 className="mb-3 text-sm font-semibold text-slate-500">{t("شعارات الشركات")}</h2>
      <div className="mb-8 grid gap-4 md:grid-cols-2">
        {(companies ?? []).map((c) => {
          const src = logoUrl(c.logo_path) ?? builtInLogo(c.id);
          return (
            <form key={c.id} action={saveCompanyBrand} className="card flex flex-col gap-4 p-5">
              <input type="hidden" name="id" value={c.id} />
              <div className="flex items-center gap-4">
                <span className="grid h-20 w-20 shrink-0 place-items-center overflow-hidden rounded-2xl bg-slate-50 ring-1 ring-slate-200">
                  {src ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={src} alt="" className="max-h-16 max-w-16 object-contain" />
                  ) : (
                    <Logo className="h-12 w-12" />
                  )}
                </span>
                <div className="min-w-0">
                  <div className="font-semibold text-slate-800">{lang === "en" ? c.name_en || c.name : c.name}</div>
                  <div className="text-xs text-slate-500">{c.is_parent ? t("الشركة الأم: شعارها يظهر في أعلى القائمة وصفحة الدخول") : t("شركة تابعة")}</div>
                </div>
              </div>
              <input type="file" name="logo" accept="image/png,image/jpeg,image/webp" className={fileCls} />
              <div className="flex flex-wrap items-center justify-between gap-3">
                <label className="flex items-center gap-2 text-sm text-slate-600">
                  {t("لون الهوية")}
                  <input type="color" name="brand_color" defaultValue={c.brand_color ?? builtInColor(c.id) ?? "#4f46e5"} className="h-9 w-12 cursor-pointer rounded-lg border border-slate-200 bg-white" />
                </label>
                <div className="flex items-center gap-2">
                  {c.logo_path && (
                    <label className="flex items-center gap-1.5 text-xs text-slate-500">
                      <input type="checkbox" name="remove" value="1" className="h-4 w-4" /> {t("حذف الشعار")}
                    </label>
                  )}
                  <SubmitButton>{t("حفظ")}</SubmitButton>
                </div>
              </div>
            </form>
          );
        })}
      </div>

      <h2 className="mb-3 text-sm font-semibold text-slate-500">{t("المنصات والشركاء")}</h2>
      <div className="mb-6 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {(partners ?? []).map((p) => (
          <form key={p.id} action={savePartner} className="card flex flex-col gap-4 p-5">
            <input type="hidden" name="id" value={p.id} />
            <div className="flex min-h-14 items-center justify-between gap-3">
              <PartnerLogo p={{ code: p.code, name: p.name, name_en: p.name_en, logo: logoUrl(p.logo_path), color: p.brand_color }} lang={lang} size="lg" />
              {p.code && <span className="text-xs text-slate-400" dir="ltr">{p.code}</span>}
            </div>
            <input type="file" name="logo" accept="image/png,image/jpeg,image/webp" className={fileCls} />
            <div className="grid grid-cols-2 gap-2">
              <input name="name" defaultValue={p.name} className={inputCls} aria-label={t("الاسم")} />
              <input name="name_en" defaultValue={p.name_en ?? ""} dir="ltr" className={inputCls} aria-label={t("الاسم بالإنجليزية")} />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="flex items-center gap-2 text-sm text-slate-600">
                {t("لون الهوية")}
                <input type="color" name="brand_color" defaultValue={p.brand_color ?? "#4f46e5"} className="h-9 w-12 cursor-pointer rounded-lg border border-slate-200 bg-white" />
              </label>
              <label className="flex items-center gap-1.5 text-xs text-slate-600">
                <input type="checkbox" name="show_on_login" defaultChecked={p.show_on_login} className="h-4 w-4 accent-indigo-700" /> {t("يظهر في صفحة الدخول")}
              </label>
            </div>
            <div className="flex items-center justify-end gap-2">
              {p.logo_path && (
                <label className="flex items-center gap-1.5 text-xs text-slate-500">
                  <input type="checkbox" name="remove" value="1" className="h-4 w-4" /> {t("حذف الشعار")}
                </label>
              )}
              <SubmitButton>{t("حفظ")}</SubmitButton>
            </div>
          </form>
        ))}
      </div>

      <form action={savePartner}>
        <Card title={t("إضافة منصة أو شريك لوجستي")}>
          <div className="grid gap-3 md:grid-cols-4">
            <input name="name" required placeholder={t("الاسم")} className={inputCls} />
            <input name="name_en" dir="ltr" placeholder="English name" className={inputCls} />
            <input type="file" name="logo" accept="image/png,image/jpeg,image/webp" className={`${fileCls} self-center`} />
            <div className="flex items-center justify-end gap-3">
              <input type="color" name="brand_color" defaultValue="#4f46e5" className="h-10 w-12 rounded-lg border border-slate-200 bg-white" />
              <input type="hidden" name="show_on_login" value="on" />
              <SubmitButton>{t("إضافة")}</SubmitButton>
            </div>
          </div>
        </Card>
      </form>
    </div>
  );
}
