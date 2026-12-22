import { signIn, forgotPassword, forgotEmail } from "./actions";
import { newCaptcha } from "@/lib/captcha";
import { SubmitButton } from "@/components/SubmitButton";
import { Icon, Icon3D } from "@/components/Icon";
import { Hero3D } from "@/components/Art3D";
import { getI18n, getTheme } from "@/lib/i18n";
import { PartnerLogo } from "@/components/PartnerLogo";
import { BrandLockup, DesignerCredit } from "@/components/DesignerMark";
import { PasswordInput } from "@/components/PasswordInput";
import { getPublicBranding } from "@/lib/branding";
import { AlertCircle, ArrowLeft, ArrowRight, CheckCircle2, History, Lock, Mail, RefreshCw, ShieldCheck, UserCheck, UserRound } from "lucide-react";

const fieldCls =
  "h-12 w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-11 pr-4 text-[15px] text-slate-800 outline-none transition placeholder:text-slate-400 hover:border-slate-300 focus:border-[#1a73e8] focus:bg-white focus:ring-4 focus:ring-[#1a73e8]/12";

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { t, lang } = await getI18n();
  const theme = await getTheme();
  const brand = await getPublicBranding();
  const sp = await searchParams;
  const year = new Date().getFullYear();
  const cap = newCaptcha();
  const features = [
    { icon: "finance", title: t("المالية والمحاسبة"), c1: "#60a5fa", c2: "#1d4ed8" },
    { icon: "employees", title: t("الموارد البشرية"), c1: "#c084fc", c2: "#7c3aed" },
    { icon: "truck", title: t("إدارة الأسطول"), c1: "#34d399", c2: "#059669" },
    { icon: "reports", title: t("الربحية والتقارير"), c1: "#fbbf24", c2: "#d97706" },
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
        <div aria-hidden className="pointer-events-none absolute -start-24 top-1/3 h-72 w-72 rounded-full bg-[#8b5cf6]/25 blur-[90px]" />
        <div aria-hidden className="pointer-events-none absolute bottom-24 end-10 h-64 w-64 rounded-full bg-[#06b6d4]/20 blur-[90px]" />
        <div aria-hidden className="pointer-events-none absolute start-1/3 top-10 h-40 w-40 rounded-full bg-[#f5b83d]/10 blur-[70px]" />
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

          <div className="my-auto py-6">
            <div className="rise text-[12px] font-semibold uppercase tracking-[0.32em] text-[#7cc0ff]"><span dir="ltr">Mansour Company</span></div>
            <h2 className="rise mt-3 text-[36px] font-extrabold leading-[1.25] xl:text-[42px]">
              {t("أهلاً بك في شركة منصور")}
              <br />
              <span className="bg-gradient-to-l from-[#c4b5fd] via-[#7cc0ff] to-[#5eead4] bg-clip-text text-transparent">{t("قوة الإدارة بين يديك")}</span>
            </h2>
            <p className="rise-2 mt-3 max-w-lg text-[15px] leading-relaxed text-blue-100/80">
              {t("منظومة متكاملة صُمّمت خصيصاً لإدارة شركات التوصيل باحتراف: المالية، الموارد البشرية، السائقون، والأسطول، في نظام واحد سريع وآمن ودقيق.")}
            </p>

            <div className="rise-2 relative mx-auto mt-2 w-full max-w-[460px]">
              <Hero3D className="w-full drop-shadow-[0_30px_40px_rgb(5_10_40/0.55)]" />
              <div className="art-float absolute start-0 top-[14%] flex items-center gap-2.5 rounded-2xl border border-white/20 bg-white/10 py-2 pe-4 ps-2 shadow-[0_12px_30px_-12px_rgb(0_0_0/0.6)] backdrop-blur-md">
                <Icon3D name="trend" c1="#6ee7b7" c2="#059669" size={34} dark />
                <span className="text-[13px] font-bold">{t("تقارير لحظية")}</span>
              </div>
              <div className="art-float absolute bottom-[12%] end-0 flex items-center gap-2.5 rounded-2xl border border-white/20 bg-white/10 py-2 pe-4 ps-2 shadow-[0_12px_30px_-12px_rgb(0_0_0/0.6)] backdrop-blur-md [animation-delay:1.2s]">
                <Icon3D name="permissions" c1="#d8b4fe" c2="#7c3aed" size={34} dark />
                <span className="text-[13px] font-bold">{t("آمن ومشفّر")}</span>
              </div>
            </div>

            <div className="rise-2 mt-2 grid grid-cols-4 gap-3">
              {features.map((f) => (
                <div key={f.icon} className="flex flex-col items-center gap-2.5 rounded-2xl border border-white/10 bg-white/[0.06] px-2 py-3.5 text-center backdrop-blur-sm">
                  <Icon3D name={f.icon} c1={f.c1} c2={f.c2} size={42} dark />
                  <span className="text-[12.5px] font-bold leading-tight">{f.title}</span>
                </div>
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
<Icon3D name="permissions" c1="#60a5fa" c2="#1d4ed8" size={58} />
              <h1 className="mt-5 text-[26px] font-extrabold text-slate-900">{t("مرحباً بعودتك")}</h1>
              <p className="mb-7 mt-1.5 text-[14.5px] text-slate-500">{t("ادخل إلى لوحة التحكم وابدأ يومك بثقة")}</p>

              {sp.error && alert(false, t("البريد أو كلمة المرور غير صحيحة."))}
              {sp.disabled && alert(false, t("هذا الحساب معطّل. تواصل مع الإدارة."))}
              {sp.sent && alert(true, t("إن كان البريد مسجلاً، وصلك رابط لتعيين كلمة المرور."))}
              {sp.captcha && alert(false, t("لم يتم التحقق من الصور. اختر كل الصور المطلوبة ثم حاول مرة أخرى."))}
              {typeof sp.hint === "string" && alert(true, `${t("البريد المسجّل لهذا الحساب:")} ${sp.hint}`)}
              {sp.nohint && alert(false, t("لم نجد حساباً بهذا الاسم. تواصل مع مدير النظام."))}

              <form action={signIn} className="space-y-5">
                <label className="block">
                  <span className="mb-2 block text-[13.5px] font-semibold text-slate-700">{t("البريد الإلكتروني أو اسم المستخدم")}</span>
                  <span className="relative block">
                    <UserRound aria-hidden className="pointer-events-none absolute inset-y-0 left-4 my-auto h-[18px] w-[18px] text-slate-400" />
                    <input name="login" type="text" required dir="ltr" autoComplete="username" autoCapitalize="none" spellCheck={false} placeholder="name@company.com" className={fieldCls} />
                  </span>
                </label>
                <label className="block">
                  <span className="mb-2 block text-[13.5px] font-semibold text-slate-700">{t("كلمة المرور")}</span>
                  <PasswordInput className={fieldCls} showLabel={t("إظهار كلمة المرور")} hideLabel={t("إخفاء كلمة المرور")} />
                </label>
                <fieldset className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5">
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 text-[13px] font-semibold text-slate-700">
                      <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600" />
                      <span>
                        {t("أنا لست روبوت: اختر كل صور")} <b className="text-[#1a73e8]">{lang === "en" ? cap.prompt.en : cap.prompt.ar}</b>
                      </span>
                    </span>
                    <a href="/login" className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-slate-400 transition hover:bg-white hover:text-slate-700" title={t("صور أخرى")} aria-label={t("صور أخرى")}>
                      <RefreshCw className="h-4 w-4" />
                    </a>
                  </div>
                  <input type="hidden" name="captcha" value={cap.token} />
                  <div className="grid grid-cols-3 gap-2">
                    {cap.tiles.map((src, i) => (
                      <label key={i} className="relative cursor-pointer">
                        <input type="checkbox" name="cap" value={i} className="peer sr-only" aria-label={`${i + 1}`} />
                        <span className="grid aspect-[4/3] place-items-center rounded-lg border border-slate-200 bg-white transition hover:border-slate-300 peer-checked:border-[#1a73e8] peer-checked:bg-[#1a73e8]/10 peer-checked:ring-2 peer-checked:ring-[#1a73e8]/40 peer-focus-visible:ring-2 peer-focus-visible:ring-[#1a73e8]/50">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={src} alt="" className="h-12 w-12 select-none" draggable={false} />
                        </span>
                        <span className="pointer-events-none absolute end-1.5 top-1.5 hidden h-5 w-5 place-items-center rounded-full bg-[#1a73e8] text-white shadow peer-checked:grid">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        </span>
                      </label>
                    ))}
                  </div>
                </fieldset>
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

              <details className="group/u mt-3 rounded-xl border border-slate-200 bg-slate-50/60 text-sm open:bg-white">
                <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 font-semibold text-[#1a73e8] [&::-webkit-details-marker]:hidden">
                  {t("نسيت البريد الإلكتروني أو اسم المستخدم؟")}
                  <Icon name="down" className="h-4 w-4 transition group-open/u:rotate-180" />
                </summary>
                <form action={forgotEmail} className="space-y-3 px-4 pb-4">
                  <p className="text-[13px] text-slate-500">{t("اكتب اسم المستخدم وسنعرض لك البريد المسجّل بشكل مخفي جزئياً. إن نسيت اسم المستخدم، ادخل ببريدك الإلكتروني مباشرة أو تواصل مع مدير النظام.")}</p>
                  <span className="relative block">
                    <UserRound aria-hidden className="pointer-events-none absolute inset-y-0 left-4 my-auto h-[18px] w-[18px] text-slate-400" />
                    <input name="username" type="text" required dir="ltr" autoCapitalize="none" spellCheck={false} placeholder="username" className={fieldCls} />
                  </span>
                  <SubmitButton className="h-11 w-full rounded-xl border border-[#1a73e8] font-semibold text-[#1a73e8] transition hover:bg-[#1a73e8]/5">
                    {t("أظهر بريدي")}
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
