import { createClient } from "@/lib/supabase/server";
import { requirePerm } from "@/lib/auth";
import { getI18n } from "@/lib/i18n";
import { sp1 } from "@/lib/gl";
import { Badge, Flash, PageHeader } from "@/components/ui";
import { FinanceFilters } from "@/components/FinanceFilters";
import { Icon } from "@/components/Icon";
import { setPeriod } from "../actions";

export default async function PeriodsPage({ searchParams }: PageProps<"/finance/periods">) {
  const ctx = await requirePerm("finance", "view");
  const sp = await searchParams;
  const { t, locale, date } = await getI18n();
  const supabase = await createClient();
  const company = ctx.companies.some((c) => c.id === sp1(sp, "company")) ? sp1(sp, "company") : ctx.companies[0]?.id;
  const year = Number(sp1(sp, "year")) || new Date().getFullYear();
  const { data } = await supabase.from("fiscal_periods").select("*").eq("company_id", company).eq("year", year);
  const byMonth = new Map((data ?? []).map((p) => [p.month, p]));
  const canEdit = ctx.can("finance", "edit");

  return (
    <div>
      <PageHeader
        module="finance"
        icon="periods"
        title={t("الفترات المالية")}
        subtitle={t("إقفال الشهر يمنع إرسال أو ترحيل أي قيد بتاريخ داخله")}
      />
      <Flash error={sp1(sp, "error") || undefined} />
      <FinanceFilters
        t={t}
        companies={ctx.companies.length > 1 ? ctx.companies : []}
        company={company ?? null}
        mode="year"
        values={{ year }}
      />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => {
          const p = byMonth.get(m);
          const closed = p?.status === "closed";
          return (
            <div key={m} className={`card rise-2 p-5 ${closed ? "bg-slate-50" : ""}`}>
              <div className="flex items-center justify-between">
                <div className="text-base font-semibold text-slate-800">
                  {new Date(year, m - 1, 1).toLocaleDateString(locale, { month: "long" })}
                </div>
                <Badge tone={closed ? "slate" : "green"}>
                  <Icon name={closed ? "periods" : "ok"} className="h-3.5 w-3.5" />
                  {closed ? t("مقفلة") : t("مفتوحة")}
                </Badge>
              </div>
              {closed && p?.closed_at && <div className="mt-2 text-xs text-slate-500">{t("أُقفلت في")} {date(p.closed_at)}</div>}
              {canEdit && (
                <form action={setPeriod} className="mt-4">
                  <input type="hidden" name="company_id" value={company} />
                  <input type="hidden" name="year" value={year} />
                  <input type="hidden" name="month" value={m} />
                  <input type="hidden" name="status" value={closed ? "open" : "closed"} />
                  <button
                    className={`w-full rounded-xl py-2 text-sm font-semibold transition ${closed ? "border border-slate-200 bg-white text-slate-600 hover:bg-slate-100" : "bg-ink text-white hover:bg-ink-2"}`}
                  >
                    {closed ? t("إعادة فتح") : t("إقفال الشهر")}
                  </button>
                </form>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
