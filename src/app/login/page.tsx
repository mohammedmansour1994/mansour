import { signIn, forgotPassword, forgotEmail } from "./actions";
import { newCaptcha } from "@/lib/captcha";
import { safePath } from "@/lib/safe-path";
import { SubmitButton } from "@/components/SubmitButton";
import { Icon } from "@/components/Icon";
import { getI18n, getTheme } from "@/lib/i18n";
import { DesignerCredit, GROUP_LOGO } from "@/components/DesignerMark";
import { PasswordInput } from "@/components/PasswordInput";
import { AlertCircle, ArrowLeft, ArrowRight, CheckCircle2, Mail, RefreshCw, ShieldCheck, UserRound } from "lucide-react";

const fieldCls =
  "h-12 w-full rounded-[5px] border border-slate-300 bg-white pl-11 pr-4 text-[15px] text-slate-800 outline-none transition placeholder:text-slate-500 focus:border-[#0a5fc2]";

/** First screen of the system: the group's welcome on the slate ground, and the sign-in form. */
export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { t, lang } = await getI18n();
  const theme = await getTheme();
  const sp = await searchParams;
  const year = new Date().getFullYear();
  const cap = newCaptcha();
  // the page to open after signing in
  const back = safePath(typeof sp.back === "string" ? sp.back : "/"), self = back === "/" ? "/login" : `/login?back=${encodeURIComponent(back)}`;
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

  return (
    <div className="flex min-h-screen flex-col bg-[var(--slate)] text-white">
      <div className="flex justify-end gap-1 px-3 pt-3">
        <a href={`/theme?to=${theme === "dark" ? "light" : "dark"}&back=${encodeURIComponent(self)}`} className="top-btn" aria-label={theme === "dark" ? t("الوضع النهاري") : t("الوضع الليلي")} title={theme === "dark" ? t("الوضع النهاري") : t("الوضع الليلي")}>
          <Icon name={theme === "dark" ? "sun" : "moon"} className="h-5 w-5" />
        </a>
        <a href={`/lang?to=${lang === "en" ? "ar" : "en"}&back=${encodeURIComponent(self)}`} className="top-txt flex h-[42px] items-center gap-2 rounded-[5px] px-3 text-[14px]">
          <Icon name="lang" className="h-5 w-5" /> {lang === "en" ? "العربية" : "English"}
        </a>
      </div>

      <main className="mx-auto grid w-full max-w-[1120px] flex-1 items-center gap-x-16 gap-y-7 px-4 pb-10 pt-4 lg:grid-cols-[1fr_440px]">
        <header className="flex flex-col items-center gap-5 text-center lg:items-start lg:text-start">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={GROUP_LOGO} alt="" className="h-[72px] w-[72px] rounded-[6px] lg:h-[104px] lg:w-[104px]" />
          <h1 className="text-balance text-[28px] font-semibold leading-[1.35] lg:text-[46px]">
            <span className="block text-[17px] font-normal text-[#d6e0ea] lg:text-[25px]">{t("أهلاً بك في شركة")}</span>
            {t("مجموعة دليفري أند مور")}
          </h1>
        </header>

        <section className="mx-auto w-full max-w-[440px] rounded-[4px] bg-white p-6 text-slate-900 shadow-[0_2px_10px_rgb(0_0_0/0.3)] sm:p-8" aria-label={t("تسجيل الدخول")}>
          <h2 className="mb-5 text-[21px] font-semibold">{t("تسجيل الدخول")}</h2>
            {sp.error && alert(false, t("البريد أو كلمة المرور غير صحيحة."))}
            {sp.disabled && alert(false, t("هذا الحساب معطّل. تواصل مع الإدارة."))}
            {sp.sent && alert(true, t("إن كان البريد مسجلاً، وصلك رابط لتعيين كلمة المرور."))}
            {sp.captcha && alert(false, t("لم يتم التحقق من الصور. اختر كل الصور المطلوبة ثم حاول مرة أخرى."))}
            {typeof sp.hint === "string" && alert(true, `${t("البريد المسجّل لهذا الحساب:")} ${sp.hint}`)}
            {sp.nohint && alert(false, t("لم نجد حساباً بهذا الاسم. تواصل مع مدير النظام."))}

            <form action={signIn} className="space-y-5">
              <input type="hidden" name="back" value={back} />
              <label className="block">
                <span className="mb-2 block text-[13.5px] font-semibold text-slate-700">{t("البريد الإلكتروني أو اسم المستخدم")}</span>
                <span className="relative block">
                  <UserRound aria-hidden className="pointer-events-none absolute inset-y-0 left-4 my-auto h-[18px] w-[18px] text-slate-500" />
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
                      {t("أنا لست روبوت: اختر كل صور")} <b className="text-[var(--deep)]">{lang === "en" ? cap.prompt.en : cap.prompt.ar}</b>
                    </span>
                  </span>
                  <a href={self} className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-slate-500 transition hover:bg-white hover:text-slate-700" title={t("صور أخرى")} aria-label={t("صور أخرى")}>
                    <RefreshCw className="h-4 w-4" />
                  </a>
                </div>
                <input type="hidden" name="captcha" value={cap.token} />
                <div className="grid grid-cols-3 gap-2">
                  {cap.tiles.map((src, i) => (
                    <label key={i} className="relative cursor-pointer">
                      <input type="checkbox" name="cap" value={i} className="peer sr-only" aria-label={`${i + 1}`} />
                      <span className="grid aspect-[4/3] place-items-center rounded-lg border border-slate-200 bg-white transition hover:border-slate-300 peer-checked:border-[#0a5fc2] peer-checked:bg-[#0a5fc2]/10 peer-checked:ring-2 peer-checked:ring-[#0a5fc2]/40 peer-focus-visible:ring-2 peer-focus-visible:ring-[#0a5fc2]/50">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={src} alt="" className="h-12 w-12 select-none" draggable={false} />
                      </span>
                      <span className="pointer-events-none absolute end-1.5 top-1.5 hidden h-5 w-5 place-items-center rounded-full bg-[#0a5fc2] text-white shadow peer-checked:grid">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      </span>
                    </label>
                  ))}
                </div>
              </fieldset>
              <SubmitButton className="flex h-12 w-full items-center justify-center gap-2 rounded-[5px] bg-[#0a5fc2] text-[16px] font-semibold text-white transition hover:bg-[#084d9e] disabled:opacity-60">
                {t("تسجيل الدخول")}
                <Arrow className="h-[18px] w-[18px]" />
              </SubmitButton>
            </form>

            <details className="group/f mt-6 rounded-xl border border-slate-200 bg-slate-50/60 text-sm open:bg-white">
              <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 font-semibold text-[var(--deep)] [&::-webkit-details-marker]:hidden">
                {t("نسيت كلمة المرور؟")}
                <Icon name="down" className="h-4 w-4 transition group-open/f:rotate-180" />
              </summary>
              <form action={forgotPassword} className="space-y-3 px-4 pb-4">
                <p className="text-[13px] text-slate-500">{t("أدخل بريدك وسنرسل لك رابطاً لتعيين كلمة مرور جديدة.")}</p>
                <span className="relative block">
                  <Mail aria-hidden className="pointer-events-none absolute inset-y-0 left-4 my-auto h-[18px] w-[18px] text-slate-500" />
                  <input name="email" type="email" required dir="ltr" placeholder="name@company.com" className={fieldCls} />
                </span>
                <SubmitButton className="h-11 w-full rounded-xl border border-[#0a5fc2] font-semibold text-[var(--deep)] transition hover:bg-[#0a5fc2]/5">
                  {t("أرسل رابط التعيين")}
                </SubmitButton>
              </form>
            </details>

            <details className="group/u mt-3 rounded-xl border border-slate-200 bg-slate-50/60 text-sm open:bg-white">
              <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 font-semibold text-[var(--deep)] [&::-webkit-details-marker]:hidden">
                {t("نسيت البريد الإلكتروني أو اسم المستخدم؟")}
                <Icon name="down" className="h-4 w-4 transition group-open/u:rotate-180" />
              </summary>
              <form action={forgotEmail} className="space-y-3 px-4 pb-4">
                <p className="text-[13px] text-slate-500">{t("اكتب اسم المستخدم وسنعرض لك البريد المسجّل بشكل مخفي جزئياً. إن نسيت اسم المستخدم، ادخل ببريدك الإلكتروني مباشرة أو تواصل مع مدير النظام.")}</p>
                <span className="relative block">
                  <UserRound aria-hidden className="pointer-events-none absolute inset-y-0 left-4 my-auto h-[18px] w-[18px] text-slate-500" />
                  <input name="username" type="text" required dir="ltr" autoCapitalize="none" spellCheck={false} placeholder="username" className={fieldCls} />
                </span>
                <SubmitButton className="h-11 w-full rounded-xl border border-[#0a5fc2] font-semibold text-[var(--deep)] transition hover:bg-[#0a5fc2]/5">
                  {t("أظهر بريدي")}
                </SubmitButton>
              </form>
            </details>
        </section>
      </main>

      <footer className="border-t border-white/15 px-4 py-4 text-[12.5px] text-[#d6e0ea]">
        <div className="mx-auto flex max-w-[1120px] flex-wrap items-center justify-between gap-x-8 gap-y-3">
          <div className="max-w-[640px] leading-relaxed">
            <div>© {year} {t("مجموعة دليفري أند مور")} · {t("جميع الحقوق محفوظة")}</div>
            <p>{t("هذا النظام وتصميمه وشيفرته البرمجية ملكية خاصة لمحمد منصور، ومحمية بقوانين حقوق الملكية الفكرية. يُمنع نسخه أو تعديله أو إعادة نشره أو استخدامه دون إذن كتابي مسبق.")}</p>
          </div>
          <DesignerCredit name={t("محمد منصور")} role={t("مصمم ومطوّر النظام")} tone="dark" />
        </div>
      </footer>
    </div>
  );
}
