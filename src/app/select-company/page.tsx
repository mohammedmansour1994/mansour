import { redirect } from "next/navigation";
import { getUserCtx, type Company } from "@/lib/auth";
import { getI18n } from "@/lib/i18n";
import { safePath } from "@/lib/safe-path";
import { splitCompanyName } from "@/lib/company-brand";
import { GROUP_LOGO } from "@/components/DesignerMark";
import { CompanyLogo } from "@/components/CompanyLogo";
import { Icon } from "@/components/Icon";
import { openCompany } from "./actions";

/** First screen after signing in: which company to work in. */
export default async function SelectCompanyPage({ searchParams }: PageProps<"/select-company">) {
  const sp = await searchParams;
  const back = safePath(typeof sp.back === "string" ? sp.back : "/");
  const ctx = await getUserCtx();
  if (ctx.allCompanies.length <= 1) redirect(back);
  const { t, lang } = await getI18n();
  const label = (c: Company) => splitCompanyName(lang === "en" ? c.name_en || c.name : c.name);
  const subsidiaries = ctx.allCompanies.filter((c) => !c.is_parent);
  const main = subsidiaries.length ? subsidiaries : ctx.allCompanies;
  const parents = subsidiaries.length ? ctx.allCompanies.filter((c) => c.is_parent) : [];

  return (
    <div className="flex min-h-screen flex-col bg-[var(--slate)] text-white">
      <form action="/auth/signout" method="post" className="flex justify-end px-3 pt-3">
        <button className="top-txt flex h-[42px] items-center gap-2 rounded-[5px] px-3 text-[14px]">
          <Icon name="logout" className="h-[18px] w-[18px]" /> {t("تسجيل الخروج")}
        </button>
      </form>
      <main className="flex flex-1 flex-col items-center justify-center gap-8 px-4 pb-14 pt-4 text-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={GROUP_LOGO} alt="" className="h-[84px] w-[84px] rounded-[6px] lg:h-[104px] lg:w-[104px]" />
        <h1 className="text-balance text-[28px] font-semibold leading-[1.35] lg:text-[46px]">
          <span className="block text-[17px] font-normal text-[#d6e0ea] lg:text-[25px]">{t("أهلاً بك في شركة")}</span>
          {t("مجموعة دليفري أند مور")}
        </h1>
        <p className="-mt-3 text-[15px] text-[#d6e0ea]">{t("اختر الشركة للبدء")}</p>
        <ul className="grid w-full max-w-[1000px] grid-cols-2 justify-center gap-3 sm:grid-cols-[repeat(auto-fit,170px)] sm:gap-4">
          {main.map((c) => {
            const [name, activity] = label(c);
            return (
              <li key={c.id} className="flex">
                <form action={openCompany} className="flex w-full">
                  <input type="hidden" name="company" value={c.id} /><input type="hidden" name="back" value={back} />
                  <button className={`flex w-full flex-col items-center gap-2 rounded-[3px] bg-[#fff] px-3 pb-3 pt-4 text-[#1d2d3e] shadow-[0_1px_3px_rgb(0_0_0/0.25)] outline-offset-2 hover:outline-3 hover:outline-[#f3cd57] focus-visible:outline-3 focus-visible:outline-[#f3cd57] ${c.id === ctx.company?.id ? "outline-3 outline-[#f3cd57]" : ""}`}>
                    <CompanyLogo id={c.id} className="h-14 w-14 !rounded-none" />
                    <span className="text-[15px] font-semibold leading-snug">{name}</span>
                    {activity && <span className="text-[12.5px] leading-snug text-[#556b82]">{activity}</span>}
                  </button>
                </form>
              </li>
            );
          })}
        </ul>
        {parents.map((c) => (
          <form key={c.id} action={openCompany}>
            <input type="hidden" name="company" value={c.id} /><input type="hidden" name="back" value={back} />
            <button className="top-txt min-h-[42px] rounded-[5px] px-4 text-[14px]">{t("الشركة الأم")}: {label(c)[0]}</button>
          </form>
        ))}
      </main>
    </div>
  );
}
