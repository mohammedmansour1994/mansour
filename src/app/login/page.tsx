import { signIn, forgotPassword } from "./actions";
import { btnCls, inputCls } from "@/components/ui";
import { SubmitButton } from "@/components/SubmitButton";
import { Icon } from "@/components/Icon";
import { getI18n, getTheme } from "@/lib/i18n";
import { Logo } from "@/components/Logo";
import { PartnerLogo } from "@/components/PartnerLogo";
import { DeliveryScene, Dots } from "@/components/Illustrations";
import { DesignerCredit } from "@/components/DesignerMark";
import { getPublicBranding } from "@/lib/branding";

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { t, lang } = await getI18n();
  const theme = await getTheme();
  const brand = await getPublicBranding();
  const sp = await searchParams;
  const features = [
    { icon: "finance", text: t("محاسبة كاملة بالقيد المزدوج واعتماد متعدد المستويات") },
    { icon: "employees", text: t("ملفات الموظفين والسائقين والمستندات وتنبيهات الانتهاء") },
    { icon: "vehicles", text: t("الأسطول والتسليم والاستلام بالصور") },
    { icon: "request", text: t("دورة صرف موثّقة: طلب، مراجعة، اعتماد، ثم سند مرقّم") },
    { icon: "income", text: t("ربحية كل سائق وسيارة ومنصة") },
  ];
  const msg = (cls: string, text: string) => <p className={`mb-4 rounded-xl p-3 text-sm ${cls}`}>{text}</p>;

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div
        className="relative hidden overflow-hidden p-12 text-white lg:flex lg:flex-col lg:justify-between"
        style={{ background: "linear-gradient(150deg, #0a0c2b 0%, #1e1b6b 55%, #4f46e5 125%)" }}
      >
        <Dots className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.07]" />
        <DeliveryScene className="pointer-events-none absolute top-6 end-0 w-[44%] max-w-[340px] opacity-30" />
        <div className="pointer-events-none absolute -end-32 -top-32 h-96 w-96 rounded-full bg-brand/40 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-40 -start-20 h-96 w-96 rounded-full bg-gold/25 blur-3xl" />
        <div className="relative flex items-center gap-3">
          {brand.companyLogo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={brand.companyLogo} alt="" className="h-12 w-12 rounded-xl bg-white object-contain p-1" />
          ) : (
            <Logo className="h-12 w-12 drop-shadow-xl" />
          )}
          <div>
            <div className="text-lg font-bold">{t("سمو ERP")}</div>
            <div className="text-xs text-white/60">{t("سمو العالمية لتوصيل الطلبات")}</div>
          </div>
        </div>
        <div className="relative">
          <h2 className="rise mb-8 max-w-md text-4xl font-bold leading-tight">{t("كل عمليات الشركة في مكان واحد")}</h2>
          <ul className="space-y-4">
            {features.map((f) => (
              <li key={f.icon} className="rise-2 flex items-center gap-3 text-white/85">
                <span className="grid h-9 w-9 place-items-center rounded-xl bg-white/10 ring-1 ring-white/15">
                  <Icon name={f.icon} className="h-[18px] w-[18px]" />
                </span>
                {f.text}
              </li>
            ))}
          </ul>
        </div>
        <div className="relative">
          {brand.partners.length > 0 && (
            <div className="mb-6">
              <div className="mb-2 text-xs text-white/50">{t("شركاؤنا")}</div>
              <div className="flex flex-wrap gap-2">
                {brand.partners.map((p) => <PartnerLogo key={p.name} p={p} lang={lang} />)}
              </div>
            </div>
          )}
          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-white/10 pt-5">
            <div className="text-xs text-white/50">© {new Date().getFullYear()} {t("سمو ERP")} · {t("جميع الحقوق محفوظة")}</div>
            <span className="flex items-center gap-2">
              <span className="text-[11px] text-white/50">{t("تصميم وتطوير")}</span>
              <DesignerCredit name={t("محمد منصور")} role={t("مصمم ومطوّر النظام")} tone="dark" />
            </span>
          </div>
        </div>
      </div>

      <div className="flex items-center justify-center bg-canvas p-6">
        <div className="w-full max-w-sm">
          <div className="mb-8 flex items-center justify-between">
            <div className="flex items-center gap-3 lg:hidden">
              <Logo className="h-10 w-10" />
              <div>
              <div className="text-xl font-bold text-slate-900">{t("سمو ERP")}</div>
              <div className="text-xs text-slate-500">{t("سمو العالمية لتوصيل الطلبات")}</div>
              </div>
            </div>
            <a
              href={`/theme?to=${theme === "dark" ? "light" : "dark"}&back=/login`}
              className="ms-auto me-2 inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
              aria-label={theme === "dark" ? t("الوضع النهاري") : t("الوضع الليلي")}
            >
              <Icon name={theme === "dark" ? "sun" : "moon"} className="h-4 w-4" />
            </a>
            <a
              href={`/lang?to=${lang === "en" ? "ar" : "en"}&back=/login`}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-600 hover:bg-slate-50"
            >
              <Icon name="lang" className="h-4 w-4" />
              {lang === "en" ? "العربية" : "English"}
            </a>
          </div>
          <h1 className="text-2xl font-bold text-slate-900">{t("تسجيل الدخول")}</h1>
          <p className="mb-6 mt-1 text-sm text-slate-500">{t("أدخل بريدك وكلمة المرور للمتابعة")}</p>

          {sp.error && msg("bg-rose-50 text-rose-700", t("البريد أو كلمة المرور غير صحيحة."))}
          {sp.disabled && msg("bg-rose-50 text-rose-700", t("هذا الحساب معطّل. تواصل مع الإدارة."))}
          {sp.sent && msg("bg-emerald-50 text-emerald-700", t("إن كان البريد مسجلاً، وصلك رابط لتعيين كلمة المرور."))}

          <form action={signIn} className="space-y-4">
            <label className="block">
              <span className="mb-1.5 block text-[13px] font-medium text-slate-600">{t("البريد الإلكتروني")}</span>
              <input name="email" type="email" required dir="ltr" className={inputCls} />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-[13px] font-medium text-slate-600">{t("كلمة المرور")}</span>
              <input name="password" type="password" required dir="ltr" className={inputCls} />
            </label>
            <SubmitButton className={`${btnCls} h-11 w-full justify-center`}>{t("دخول")}</SubmitButton>
          </form>

          <details className="mt-6 text-sm">
            <summary className="cursor-pointer font-medium text-brand">{t("نسيت كلمة المرور؟")}</summary>
            <form action={forgotPassword} className="mt-3 space-y-2">
              <input name="email" type="email" required dir="ltr" placeholder={t("البريد الإلكتروني")} className={inputCls} />
              <SubmitButton className="h-10 w-full rounded-xl border border-brand text-brand hover:bg-indigo-50">{t("أرسل رابط التعيين")}</SubmitButton>
            </form>
          </details>

          <div className="mt-12 flex flex-col items-center gap-2 border-t border-slate-200 pt-6 text-center lg:hidden">
            <DesignerCredit name={t("محمد منصور")} role={t("مصمم ومطوّر النظام")} />
            <div className="text-[11px] text-slate-400">© {new Date().getFullYear()} {t("سمو ERP")} · {t("جميع الحقوق محفوظة")}</div>
          </div>
        </div>
      </div>
    </div>
  );
}
