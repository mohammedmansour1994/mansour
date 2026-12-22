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
    <div className="flex min-h-screen flex-col bg-slate-50 lg:flex-row">
      {/* welcome */}
      <header className="relative flex flex-col overflow-hidden bg-[linear-gradient(165deg,#0f2d63_0%,#0a2049_55%,#071531_100%)] px-5 pb-9 pt-5 text-white md:px-10 lg:w-[44%] lg:px-14 lg:py-10">
        <div aria-hidden className="hero-photo pointer-events-none absolute inset-0" />
        <div className="relative flex items-center justify-between gap-3">
          <BrandLockup name={t("شركة منصور")} size="sm" />
          <form action="/auth/signout" method="post">
            <button className="inline-flex h-10 items-center gap-2 rounded-lg px-3 text-sm font-semibold text-[#d5e2f7] transition hover:bg-white/10 hover:text-white">
              <Icon name="logout" className="h-4 w-4" /> {t("تسجيل الخروج")}
            </button>
          </form>
        </div>
        <div className="relative mt-8 lg:my-auto lg:py-10">
          <h1>
            <span className="block text-[17px] font-semibold text-[#d5e2f7] lg:text-[22px]">{t("مرحبًا بكم في")}</span>
            <span className="mt-1 block text-[27px] font-extrabold leading-[1.35] lg:text-[30px] xl:text-[36px] 2xl:text-[44px]">
              {lang === "en" ? <>{GROUP_NAME} Group</> : <>مجموعة <bdi dir="ltr">{GROUP_NAME}</bdi></>}
            </span>
            <span className="block text-[18px] font-bold text-[#e3c27a] lg:text-[24px]">{t("للخدمات اللوجستية")}</span>
          </h1>
          <p className="mt-4 max-w-md text-balance text-[14.5px] leading-[1.9] text-[#d5e2f7] lg:mt-6 lg:text-[16.5px]">{t("يسعدنا وجودكم معنا. يوم موفق وإنجاز جديد مع كل طلب نوصله.")}</p>
        </div>
      </header>

      {/* companies */}
      <main className="flex flex-1 flex-col px-4 py-7 md:px-10 lg:justify-center lg:px-14 lg:py-10">
        <div className="mx-auto w-full max-w-[640px]">
          <h2 className="text-[20px] font-extrabold text-[var(--navy)] lg:text-[26px]">
            {t("أهلاً")}{first ? `، ${first}` : ""}
          </h2>
          <p className="mt-1 text-[14.5px] text-slate-600">{t("اختر الشركة للبدء")}</p>

          <ul className="mt-5 divide-y divide-[var(--hair)] overflow-hidden rounded-2xl border border-[var(--hair)] bg-white shadow-[0_18px_40px_-30px_rgb(11_27_63/0.5)] lg:mt-6">
            {main.map((c) => {
              const [name, activity] = label(c);
              const open = c.id === ctx.company?.id;
              return (
                <li key={c.id}>
                  <form action={openCompany}>
                    <input type="hidden" name="company" value={c.id} />
                    <button
                      style={{ "--c": builtInColor(c.id) ?? "#1a73e8" } as CSSProperties}
                      className="group relative flex w-full items-center gap-4 px-4 py-4 text-start transition-colors hover:bg-slate-50 focus-visible:bg-slate-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#1a73e8] lg:px-6 lg:py-[18px]"
                    >
                      <span aria-hidden className="absolute inset-y-0 start-0 w-1 bg-[var(--c)] opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100" />
                      <span className="grid h-[58px] w-[58px] shrink-0 place-items-center rounded-xl border border-[var(--hair)] bg-[#ffffff] lg:h-16 lg:w-16">
                        <CompanyLogo id={c.id} className="h-11 w-11 !rounded-none lg:h-[52px] lg:w-[52px]" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[17.5px] font-extrabold leading-snug text-[var(--navy)] lg:text-[20px]">{name}</span>
                        {activity && <span className="mt-0.5 block text-[13px] text-slate-600 lg:text-[14px]">{activity}</span>}
                      </span>
                      {open && <span className="hidden shrink-0 text-[12.5px] font-semibold text-emerald-700 sm:block">{t("مفتوحة الآن")}</span>}
                      <Icon name={arrow} className="h-5 w-5 shrink-0 text-slate-400 transition-colors group-hover:text-[var(--navy)]" strokeWidth={2} />
                    </button>
                  </form>
                </li>
              );
            })}
          </ul>

          {parents.map((c) => (
            <form key={c.id} action={openCompany} className="mt-5">
              <input type="hidden" name="company" value={c.id} />
              <button className="inline-flex items-center gap-2 rounded-lg py-2 text-[13.5px] font-semibold text-slate-600 hover:text-[var(--navy)]">
                {t("الشركة الأم")}: {label(c)[0]} <Icon name={arrow} className="h-3.5 w-3.5" />
              </button>
            </form>
          ))}
        </div>
      </main>
    </div>
  );
}
