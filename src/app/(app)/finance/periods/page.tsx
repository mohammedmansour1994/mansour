import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { requirePerm } from "@/lib/auth";
import { getI18n } from "@/lib/i18n";
import { sp1 } from "@/lib/gl";
import { SubmitButton } from "@/components/SubmitButton";
import { Badge, Card, Flash, PageHeader, btnCls, btnDangerCls } from "@/components/ui";
import { FinanceFilters } from "@/components/FinanceFilters";
import { Icon } from "@/components/Icon";
import { setPeriod } from "../actions";
import { setYear } from "../erp-actions";

export default async function PeriodsPage({ searchParams }: PageProps<"/finance/periods">) {
  const ctx = await requirePerm("finance", "view");
  const sp = await searchParams;
  const { t, locale, date, money } = await getI18n();
  const supabase = await createClient();
  const company = ctx.companies.some((c) => c.id === sp1(sp, "company")) ? sp1(sp, "company") : ctx.companies[0]?.id;
  const year = Number(sp1(sp, "year")) || new Date().getFullYear();
  const [{ data }, { data: done }] = await Promise.all([
    supabase.from("fiscal_periods").select("*").eq("company_id", company).eq("year", year),
    supabase.from("fiscal_years").select("*").eq("year", year).maybeSingle(),
  ]);
  const gm = ctx.profile.role === "gm";
  const over = year < new Date().getFullYear();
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
      <Flash ok={sp.ok ? t("تم بنجاح") : undefined} error={sp1(sp, "error") || undefined} />
      <FinanceFilters
        t={t}
        companies={ctx.companies.length > 1 ? ctx.companies : []}
        company={company ?? null}
        mode="year"
        values={{ year }}
      />
      <Card
        title={`${t("إقفال سنة")} ${year}`}
        subtitle={done ? `${t("أُقفلت في")} ${date(done.closed_at)}` : t("يقفل كل شهور السنة، ويرحّل صافي الربح إلى الأرباح المحتجزة بقيد واحد")}
        actions={done ? <Badge tone="slate"><Icon name="periods" className="h-3.5 w-3.5" /> {t("السنة مقفلة")}</Badge> : undefined}
      >
        {done && (
          <p className="mb-3 text-sm text-slate-700">
            {Number(done.net_profit) < 0 ? t("صافي الخسارة") : t("صافي الربح")}: <b className="num">{money(Math.abs(Number(done.net_profit)))}</b>
            {done.entry_id && <> · <Link href={`/finance/journal/${done.entry_id}`} className="font-semibold text-brand hover:underline">{t("قيد الإقفال")}</Link></>}
          </p>
        )}
        {!gm ? <p className="text-sm text-slate-500">{t("إقفال السنة وإعادة فتحها للمدير العام فقط.")}</p> : !done && !over ? <p className="text-sm text-slate-500">{t("السنة لسه شغالة. تقدر تقفلها بعد 31 ديسمبر.")}</p> : (
          <details>
            <summary className="w-fit cursor-pointer list-none rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 [&::-webkit-details-marker]:hidden">{done ? t("إعادة فتح السنة") : t("إقفال السنة")}</summary>
            <form action={setYear} className="mt-3 flex flex-wrap items-center gap-3 rounded-xl bg-slate-50 p-4 text-sm text-slate-700">
              <input type="hidden" name="year" value={year} />
              <input type="hidden" name="action" value={done ? "reopen" : "close"} />
              <span className="min-w-52 flex-1">{done ? t("هيتلغى قيد الإقفال ويتفتح شهر ديسمبر. متأكد؟") : t("مش هينفع تسجيل أي حاجة بتاريخ السنة دي بعد الإقفال. متأكد؟")}</span>
              <SubmitButton className={done ? btnDangerCls : btnCls}>{done ? t("نعم، افتح السنة") : t("نعم، اقفل السنة")}</SubmitButton>
            </form>
          </details>
        )}
      </Card>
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
              {canEdit && !done && (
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
