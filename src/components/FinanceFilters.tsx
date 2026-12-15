import type { T } from "@/lib/i18n";
import { Icon } from "./Icon";

const sel = "h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-brand";

/** Company + period selector used on every finance page (GET form, so links are shareable). */
export function FinanceFilters({
  t,
  companies,
  company,
  mode,
  values,
  extra,
}: {
  t: T;
  companies: { id: string; name: string }[];
  company: string | null;
  mode: "month" | "range" | "asof" | "year";
  values: { month?: string; from?: string; to?: string; asof?: string; year?: number };
  extra?: React.ReactNode;
}) {
  return (
    <form className="rise mb-6 flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200/80 bg-white p-2.5 shadow-sm">
      <span className="grid h-10 w-10 place-items-center rounded-xl bg-slate-50 text-slate-500">
        <Icon name="filter" className="h-4 w-4" />
      </span>
      {companies.length > 1 && (
        <select name="company" defaultValue={company ?? ""} className={sel} aria-label={t("الشركة")}>
          <option value="">{t("كل الشركات (مجمّع)")}</option>
          {companies.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
      )}
      {mode === "month" && <input type="month" name="month" defaultValue={values.month} className={sel} aria-label={t("الشهر")} />}
      {mode === "year" && <input type="number" name="year" defaultValue={values.year} min={2020} max={2100} className={`${sel} w-28`} aria-label={t("السنة")} />}
      {mode === "range" && (
        <>
          <span className="text-sm text-slate-500">{t("من")}</span>
          <input type="date" name="from" defaultValue={values.from} className={sel} />
          <span className="text-sm text-slate-500">{t("إلى")}</span>
          <input type="date" name="to" defaultValue={values.to} className={sel} />
        </>
      )}
      {mode === "asof" && (
        <>
          <span className="text-sm text-slate-500">{t("كما في")}</span>
          <input type="date" name="asof" defaultValue={values.asof} className={sel} />
        </>
      )}
      {extra}
      <button className="h-10 rounded-xl bg-ink px-4 text-sm font-semibold text-white transition hover:bg-ink-2">{t("عرض")}</button>
    </form>
  );
}
