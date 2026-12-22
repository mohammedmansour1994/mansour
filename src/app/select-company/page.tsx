import type { CSSProperties } from "react";
import { redirect } from "next/navigation";
import { getUserCtx, type Company } from "@/lib/auth";
import { getI18n } from "@/lib/i18n";
import { builtInColor, splitCompanyName } from "@/lib/company-brand";
import { BrandLockup } from "@/components/DesignerMark";
import { CompanyLogo } from "@/components/CompanyLogo";
import { Icon } from "@/components/Icon";
import { openCompany } from "./actions";

/** The group that owns the companies, as shown in the welcome message. */
const GROUP_NAME = "Delivery and More";

/** First screen after signing in: which company to work in. */
export default async function SelectCompanyPage() {
  const ctx = await getUserCtx();
  if (ctx.allCompanies.length <= 1) redirect("/");
  const { t, lang } = await getI18n();
  const label = (c: Company) => splitCompanyName(lang === "en" ? c.name_en || c.name : c.name);
  const subsidiaries = ctx.allCompanies.filter((c) => !c.is_parent);
  const main = subsidiaries.length ? subsidiaries : ctx.allCompanies;
  const parents = subsidiaries.length ? ctx.allCompanies.filter((c) => c.is_parent) : [];
  const arrow = lang === "ar" ? "left" : "right";
  const first = ctx.profile.full_name?.split(" ")[0];

  return (
    <div className="sky-page relative min-h-screen">
      <header className="relative overflow-hidden bg-[linear-gradient(160deg,#0c2a5f_0%,#0a2252_45%,#071735_100%)] px-4 pb-28 pt-5 text-white md:px-10 md:pb-32">
        <div aria-hidden className="pointer-events-none absolute inset-0 bg-[url(/kuwait-skyline.jpg)] bg-cover bg-bottom opacity-10 mix-blend-luminosity" />
        <div aria-hidden className="pointer-events-none absolute -top-32 end-0 h-80 w-80 rounded-full bg-[#1a73e8]/40 blur-[100px]" />
        <div className="relative mx-auto flex max-w-[1180px] items-center justify-between gap-3">
          <BrandLockup name={t("شركة منصور")} size="sm" />
          <form action="/auth/signout" method="post">
            <button className="inline-flex h-10 items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-3.5 text-sm font-semibold backdrop-blur transition hover:bg-white/20">
              <Icon name="logout" className="h-4 w-4" /> {t("تسجيل الخروج")}
            </button>
          </form>
        </div>
        <div className="relative mx-auto mt-10 max-w-[1180px] text-center">
          <p className="text-[15px] font-semibold text-[#bfe0ff] md:text-[17px]">{t("أهلاً")}{first ? `، ${first}` : ""} 👋</p>
          <h1 className="mx-auto mt-2 max-w-3xl text-balance text-[25px] font-black leading-[1.4] md:text-[40px]">
            {t("مرحبًا بكم في")} <span className="block text-[27px] leading-[1.35] text-[#ffd77a] md:text-[46px]">
              {lang === "en" ? <>{GROUP_NAME} Group</> : <>مجموعة <bdi dir="ltr">{GROUP_NAME}</bdi></>}
            </span>
            <span className="block text-[19px] font-bold text-white md:text-[28px]">{t("للخدمات اللوجستية")}</span>
          </h1>
          <p className="mx-auto mt-3 max-w-xl text-balance text-[14.5px] font-medium leading-relaxed text-[#e6efff] md:text-[17px]">{t("يسعدنا وجودكم معنا. يوم موفق وإنجاز جديد مع كل طلب نوصله.")}</p>
          <p className="mt-4 text-[14px] font-bold text-white md:text-[15px]">{t("اختر الشركة للبدء")}</p>
        </div>
      </header>

      <main className="relative z-10 mx-auto -mt-20 max-w-[1180px] px-4 pb-12 md:px-10">
        <div className="flex flex-wrap justify-center gap-3 md:gap-5">
          {main.map((c) => {
            const [name, activity] = label(c);
            const color = builtInColor(c.id) ?? "#1a73e8";
            const open = c.id === ctx.company?.id;
            // the cards stay white in dark mode too, so their text uses fixed colours
            return (
              <form key={c.id} action={openCompany} className="w-full sm:w-[calc(50%-0.625rem)] lg:w-[calc(33.333%-0.875rem)]">
                <input type="hidden" name="company" value={c.id} />
                <button
                  style={{ "--c": color } as CSSProperties}
                  className="ref-card group relative !border-white !bg-none !bg-[#ffffff] flex h-full w-full items-center gap-4 overflow-hidden p-4 text-start transition duration-200 hover:-translate-y-1 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-[var(--c)] sm:flex-col sm:gap-0 sm:px-6 sm:pb-6 sm:pt-8 sm:text-center"
                >
                  <span aria-hidden className="absolute inset-x-0 top-0 h-1.5 bg-[var(--c)]" />
                  <CompanyLogo id={c.id} className="h-[68px] w-[68px] shrink-0 transition duration-200 group-hover:scale-105 sm:h-28 sm:w-28" />
                  <span className="min-w-0 flex-1 sm:mt-5 sm:flex-none">
                    <span className="block text-[19px] font-black leading-snug text-[#0b1b3f] sm:text-[23px]">{name}</span>
                    {activity && <span className="mt-1 block text-[13px] font-semibold text-[#475569] sm:text-[14.5px]">{activity}</span>}
                    {open && <span className="mt-1.5 inline-block rounded-full bg-[#dcfce7] px-2.5 py-0.5 text-[11.5px] font-bold text-[#166534]">{t("مفتوحة الآن")}</span>}
                  </span>
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[var(--c)] text-white sm:mt-5 sm:flex sm:h-11 sm:w-full sm:items-center sm:justify-center sm:gap-2 sm:text-[15px] sm:font-bold">
                    <span className="hidden sm:inline">{t("دخول")}</span> <Icon name={arrow} className="h-4 w-4" strokeWidth={2.4} />
                  </span>
                </button>
              </form>
            );
          })}
        </div>

        {parents.map((c) => (
          <form key={c.id} action={openCompany} className="mt-8 text-center">
            <input type="hidden" name="company" value={c.id} />
            <button className="inline-flex items-center gap-2 rounded-xl px-4 py-2 text-[13.5px] font-semibold text-slate-600 hover:bg-white/60 hover:text-slate-900">
              {t("الشركة الأم")}: {label(c)[0]} <Icon name={arrow} className="h-3.5 w-3.5" />
            </button>
          </form>
        ))}
      </main>
    </div>
  );
}
