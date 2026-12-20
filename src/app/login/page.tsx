import { signIn, forgotPassword } from "./actions";
import { SubmitButton } from "@/components/SubmitButton";
import { Icon } from "@/components/Icon";
import { getI18n, getTheme } from "@/lib/i18n";
import { PartnerLogo } from "@/components/PartnerLogo";
import { BrandLockup, DesignerCredit } from "@/components/DesignerMark";
import { PasswordInput } from "@/components/PasswordInput";
import { DashboardPreview } from "@/components/DashboardPreview";
import { getPublicBranding } from "@/lib/branding";
import { AlertCircle, ArrowLeft, ArrowRight, CheckCircle2, History, Lock, Mail, ShieldCheck, UserCheck } from "lucide-react";

const fieldCls =
  "h-12 w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-11 pr-4 text-[15px] text-slate-800 outline-none transition placeholder:text-slate-400 hover:border-slate-300 focus:border-[#1a73e8] focus:bg-white focus:ring-4 focus:ring-[#1a73e8]/12";

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { t, lang } = await getI18n();
  const theme = await getTheme();
  const brand = await getPublicBranding();
  const sp = await searchParams;
  const year = new Date().getFullYear();
  const features = [
    { icon: "finance", title: t("المالية والمحاسبة"), text: t("قيد مزدوج واعتماد متعدد المستويات") },
    { icon: "employees", title: t("الموارد البشرية"), text: t("ملفات الموظفين والسائقين والمستندات") },
    { icon: "vehicles", title: t("إدارة الأسطول"), text: t("التسليم والاستلام بالصور") },
    { icon: "income", title: t("الربحية والتقارير"), text: t("ربحية كل سائق وسيارة ومنصة") },
  ];
  const Arrow = lang === "en" ? ArrowRight : ArrowLeft;
  const alert = (ok: boolean, text: string) => (
    <div
      role="alert"
      className={`mb-5 flex items-start gap-2.5 rounded-xl border p-3.5 text-sm ${ok ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "border-rose-200 bg-rose-50 text-rose-700"}`}
    >
      {ok ? <CheckCircle2 className="mt-px h-[18px] w-[18px] shrink-0" /> : <AlertCircle className="mt-px h-[18px] w-[18px] shrink-0" />}
      <span>{text}</span>
    </div>
  );
  const toolBtn =
    "inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white/80 text-sm font-medium text-slate-600 shadow-sm backdrop-blur transition hover:bg-white hover:text-slate-900";

  return (
    <div className="grid min-h-screen lg:grid-cols-[minmax(0,1.08fr)_minmax(0,1fr)]">
      {/* ---------- Brand panel (large screens) ---------- */}
      <aside className="relative hidden overflow-hidden bg-[#081b3f] text-white lg:flex lg:flex-col">
        <div aria-hidden className="pointer-events-none absolute inset-0 bg-[linear-gradient(160deg,#0c2a5f_0%,#0a2252_45%,#071735_100%)]" />
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-[0.07]"
          style={{ backgroundImage: "radial-gradient(circle at 1px 1px, #fff 1px, transparent 0)", backgroundSize: "26px 26px" }}
        />
        <div aria-hidden className="pointer-events-none absolute -end-40 -top-40 h-[28rem] w-[28rem] rounded-full bg-[#1a73e8]/35 blur-[110px]" />
        <div aria-hidden className="pointer-events-none absolute -start-24 top-1/3 h-72 w-72 rounded-full bg-[#2c8af5]/20 blur-[90px]" />
        {/* Kuwait City skyline fading into the navy */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 bottom-0 h-[46%] bg-[url(/kuwait-skyline.jpg)] bg-cover bg-bottom opacity-40 mix-blend-luminosity"
          style={{ maskImage: "linear-gradient(to bottom, transparent 0, #000 55%)", WebkitMaskImage: "linear-gradient(to bottom, transparent 0, #000 55%)" }}
        />
        <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-[46%] bg-gradient-to-t from-[#071735] via-[#071735]/60 to-transparent" />

        <div className="relative flex flex-1 flex-col px-12 py-10 xl:px-16">
          <div className="flex items-center gap-4">
            <BrandLockup name={t("شركة منصور")} product="" />
            {brand.companyLogo && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={brand.companyLogo} alt="" className="ms-auto h-12 w-12 rounded-xl bg-white object-contain p-1 shadow-lg" />
            )}
          </div>

          <div className="my-auto max-w-xl py-10">
            <span className="rise inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.07] px-3.5 py-1.5 text-[12.5px] font-medium text-blue-100 backdrop-blur">
              <span className="h-1.5 w-1.5 rounded-full bg-[#4ade80] shadow-[0_0_8px_#4ade80]" />
              {t("منصة الإدارة الذكية لشركات التوصيل")}
            </span>
            <div className="rise mt-7 text-[12px] font-semibold uppercase tracking-[0.32em] text-[#7cc0ff]"><span dir="ltr">Mansour Company</span></div>
            <h2 className="rise mt-3 text-[38px] font-extrabold leading-[1.25] xl:text-[44px]">
              {t("أهلاً بك في شركة منصور")}
              <br />
              <span className="bg-gradient-to-l from-[#7cc0ff] to-[#3aa0ff] bg-clip-text text-transparent">{t("قوة الإدارة بين يديك")}</span>
            </h2>
            <p className="rise-2 mt-4 max-w-lg text-[15.5px] leading-relaxed text-blue-100/80">
              {t("منظومة متكاملة صُمّمت خصيصاً لإدارة شركات التوصيل باحتراف: المالية، الموارد البشرية، السائقون، والأسطول، في نظام واحد سريع وآمن ودقيق.")}
            </p>
            <DashboardPreview className="rise-2 mt-8" />
            <div className="rise-2 mt-6 flex flex-wrap gap-2">
              {features.map((f) => (
                <span key={f.icon} className="inline-flex items-center gap-2 rounded-full border border-white/12 bg-white/[0.06] py-1.5 pe-3.5 ps-1.5 text-[13px] font-semibold backdrop-blur-sm">
                  <span className="grid h-7 w-7 place-items-center rounded-full bg-gradient-to-br from-[#3aa0ff] to-[#1a5fd0]">
                    <Icon name={f.icon} className="h-3.5 w-3.5" />
                  </span>
                  {f.title}
                </span>
              ))}
            </div>
          </div>

          <div>
            {brand.partners.length > 0 && (
              <div className="mb-6">
                <div className="mb-2.5 text-xs font-medium text-blue-100/55">{t("شركاؤنا")}</div>
                <div className="flex flex-wrap gap-2">
                  {brand.partners.map((p) => <PartnerLogo key={p.name} p={p} lang={lang} />)}
                </div>
              </div>
            )}
            <div className="flex flex-wrap items-center justify-between gap-4 border-t border-white/10 pt-5">
              <div className="text-xs text-blue-100/55">© {year} {t("شركة منصور")} · {t("جميع الحقوق محفوظة")}</div>
              <span className="flex items-center gap-2">
                <span className="text-[11px] text-blue-100/55">{t("تصميم وتطوير")}</span>
                <DesignerCredit name={t("محمد منصور")} role={t("مصمم ومطوّر النظام")} tone="dark" />
              </span>
            </div>
          </div>
        </div>
      </aside>

      {/* ---------- Sign-in side ---------- */}
      <main className="sky-page relative flex min-h-screen flex-col">
        {/* phones: navy brand header over the skyline */}
        <div className="relative overflow-hidden bg-[#0a2252] px-5 pb-16 pt-5 lg:hidden">
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 bg-[url(/kuwait-skyline.jpg)] bg-cover bg-bottom opacity-30 mix-blend-luminosity"
          />
          <div aria-hidden className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#0a2252] via-[#0a2252]/70 to-[#0a2252]/30" />
          <div className="relative flex items-center justify-between gap-3">
            <BrandLockup name={t("شركة منصور")} product="" size="sm" />
          </div>
          <div className="relative mt-6 text-[22px] font-extrabold leading-snug text-white">
            {t("أهلاً بك في شركة منصور")}
            <div className="text-[16px] font-bold text-[#7cc0ff]">{t("قوة الإدارة بين يديك")}</div>
          </div>
        </div>

        <div className="absolute end-5 top-5 z-10 flex items-center gap-2 max-lg:top-4 lg:end-8 lg:top-7">
          <a
            href={`/theme?to=${theme === "dark" ? "light" : "dark"}&back=/login`}
            className={`${toolBtn} w-10 max-lg:border-white/20 max-lg:bg-white/10 max-lg:text-white`}
            aria-label={theme === "dark" ? t("الوضع النهاري") : t("الوضع الليلي")}
            title={theme === "dark" ? t("الوضع النهاري") : t("الوضع الليلي")}
          >
            <Icon name={theme === "dark" ? "sun" : "moon"} className="h-4 w-4" />
          </a>
          <a
            href={`/lang?to=${lang === "en" ? "ar" : "en"}&back=/login`}
            className={`${toolBtn} px-3 max-lg:border-white/20 max-lg:bg-white/10 max-lg:text-white`}
          >
            <Icon name="lang" className="h-4 w-4" />
            {lang === "en" ? "العربية" : "English"}
          </a>
        </div>

        <div className="flex flex-1 items-start justify-center px-4 pb-10 max-lg:-mt-10 lg:items-center lg:px-10 lg:py-16">
          <div className="w-full max-w-[440px]">
            <div className="ref-card rise relative rounded-[26px] p-7 shadow-[0_24px_60px_-24px_rgb(15_53_118/0.45)] sm:p-9">
              <span className="grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br from-[#3aa0ff] to-[#1a5fd0] text-white shadow-[0_10px_24px_-8px_rgb(26_115_232/0.8)]">
                <ShieldCheck className="h-7 w-7" />
              </span>
              <h1 className="mt-5 text-[26px] font-extrabold text-slate-900">{t("مرحباً بعودتك")}</h1>
              <p className="mb-7 mt-1.5 text-[14.5px] text-slate-500">{t("ادخل إلى لوحة التحكم وابدأ يومك بثقة")}</p>

              {sp.error && alert(false, t("البريد أو كلمة المرور غير صحيحة."))}
              {sp.disabled && alert(false, t("هذا الحساب معطّل. تواصل مع الإدارة."))}
              {sp.sent && alert(true, t("إن كان البريد مسجلاً، وصلك رابط لتعيين كلمة المرور."))}

              <form action={signIn} className="space-y-5">
                <label className="block">
                  <span className="mb-2 block text-[13.5px] font-semibold text-slate-700">{t("البريد الإلكتروني")}</span>
                  <span className="relative block">
                    <Mail aria-hidden className="pointer-events-none absolute inset-y-0 left-4 my-auto h-[18px] w-[18px] text-slate-400" />
                    <input name="email" type="email" required dir="ltr" autoComplete="email" placeholder="name@company.com" className={fieldCls} />
                  </span>
                </label>
                <label className="block">
                  <span className="mb-2 block text-[13.5px] font-semibold text-slate-700">{t("كلمة المرور")}</span>
                  <PasswordInput className={fieldCls} showLabel={t("إظهار كلمة المرور")} hideLabel={t("إخفاء كلمة المرور")} />
                </label>
                <SubmitButton className="group flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-l from-[#1a73e8] to-[#2c8af5] text-[15.5px] font-bold text-white shadow-[0_10px_24px_-10px_rgb(26_115_232/0.9)] transition hover:from-[#155fc4] hover:to-[#1a73e8] active:scale-[.99] disabled:opacity-60">
                  {t("تسجيل الدخول")}
                  <Arrow className="h-[18px] w-[18px]" />
                </SubmitButton>
              </form>

              <details className="group/f mt-6 rounded-xl border border-slate-200 bg-slate-50/60 text-sm open:bg-white">
                <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 font-semibold text-[#1a73e8] [&::-webkit-details-marker]:hidden">
                  {t("نسيت كلمة المرور؟")}
                  <Icon name="down" className="h-4 w-4 transition group-open/f:rotate-180" />
                </summary>
                <form action={forgotPassword} className="space-y-3 px-4 pb-4">
                  <p className="text-[13px] text-slate-500">{t("أدخل بريدك وسنرسل لك رابطاً لتعيين كلمة مرور جديدة.")}</p>
                  <span className="relative block">
                    <Mail aria-hidden className="pointer-events-none absolute inset-y-0 left-4 my-auto h-[18px] w-[18px] text-slate-400" />
                    <input name="email" type="email" required dir="ltr" placeholder="name@company.com" className={fieldCls} />
                  </span>
                  <SubmitButton className="h-11 w-full rounded-xl border border-[#1a73e8] font-semibold text-[#1a73e8] transition hover:bg-[#1a73e8]/5">
                    {t("أرسل رابط التعيين")}
                  </SubmitButton>
                </form>
              </details>

              <div className="mt-7 grid grid-cols-3 gap-2 border-t border-slate-100 pt-5 text-center text-[11.5px] font-medium text-slate-500">
                {[
                  { I: Lock, text: t("اتصال مشفّر") },
                  { I: UserCheck, text: t("صلاحيات حسب الدور") },
                  { I: History, text: t("سجل تدقيق كامل") },
                ].map(({ I, text }) => (
                  <span key={text} className="flex flex-col items-center gap-1.5">
                    <span className="grid h-8 w-8 place-items-center rounded-full bg-emerald-50 text-emerald-600">
                      <I className="h-4 w-4" />
                    </span>
                    {text}
                  </span>
                ))}
              </div>
            </div>

            <footer className="mt-8 text-center">
              <div className="mb-4 flex justify-center lg:hidden">
                <DesignerCredit name={t("محمد منصور")} role={t("مصمم ومطوّر النظام")} />
              </div>
              <div className="text-[12.5px] font-semibold text-slate-600">
                © {year} {t("شركة منصور")} · {t("جميع الحقوق محفوظة")}
              </div>
              <p className="mx-auto mt-1.5 max-w-[400px] text-[11.5px] leading-relaxed text-slate-500">
                {t("هذا النظام وتصميمه وشيفرته البرمجية ملكية خاصة لمحمد منصور، ومحمية بقوانين حقوق الملكية الفكرية. يُمنع نسخه أو تعديله أو إعادة نشره أو استخدامه دون إذن كتابي مسبق.")}
              </p>
              <div className="mt-3 text-[11px] text-slate-400" dir="ltr">Mansour Company · Kuwait</div>
            </footer>
          </div>
        </div>
      </main>
    </div>
  );
}
