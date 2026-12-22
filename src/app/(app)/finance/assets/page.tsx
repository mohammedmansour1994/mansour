import { createClient } from "@/lib/supabase/server";
import { requirePerm } from "@/lib/auth";
import { getI18n } from "@/lib/i18n";
import { accLabel, loadGl, rpcAll, sp1, todayIso } from "@/lib/gl";
import { round3 } from "@/lib/invoices";
import { ASSET_STATUS, type Asset, type AssetState } from "@/lib/assets";
import { Card, Field, Flash, Kpi, PageHeader, btnCls, btnDangerCls, inputCls } from "@/components/ui";
import { AssetEditor } from "@/components/AssetEditor";
import { ReportTable } from "@/components/ReportTable";
import { SubmitButton } from "@/components/SubmitButton";
import { runDepreciation, undoDepreciation } from "./actions";

/** Fixed assets: what each cost, how much is depreciated, and one button that records the months that are due. */
export default async function AssetsPage({ searchParams }: PageProps<"/finance/assets">) {
  const ctx = await requirePerm("finance", "view");
  const sp = await searchParams;
  const { t, lang, money, date } = await getI18n();
  const supabase = await createClient();
  const [gl, { data }, states] = await Promise.all([
    loadGl(supabase),
    supabase.from("fixed_assets").select("*").neq("status", "cancelled").order("purchase_date", { ascending: false }).limit(1000),
    rpcAll<AssetState>(supabase, "asset_list", { p_company: ctx.company?.id }, ["id"]),
  ]);
  const state = new Map(states.map((s) => [s.id, s]));
  const assets = (data ?? []) as Asset[];
  const live = assets.filter((a) => a.status === "active");
  const sum = (get: (a: Asset) => number) => round3(live.reduce((s, a) => s + get(a), 0));
  const done = (a: Asset) => Number(state.get(a.id)?.done ?? 0);
  const book = (a: Asset) => (a.status === "active" ? Number(state.get(a.id)?.book_value ?? 0) : 0);
  const next = (a: Asset) => (a.status === "active" ? Number(state.get(a.id)?.next_amount ?? 0) : 0);
  const thisMonth = todayIso().slice(0, 7);
  const due = live.filter((a) => next(a) > 0 && state.get(a.id)!.next_month.slice(0, 7) < thisMonth);
  const since = due.map((a) => state.get(a.id)!.next_month).sort()[0];
  const lastDone = live.map((a) => state.get(a.id)?.last_month ?? "").sort().at(-1);

  return (
    <div>
      <PageHeader module="finance" icon="assets" title={t("الأصول الثابتة والإهلاك")} subtitle={t("السيارات والأجهزة والأثاث: تكلفتها، وإهلاكها كل شهر، وقيمتها دلوقتي")} />
      <Flash ok={sp.ok ? t("تم بنجاح") : undefined} error={sp1(sp, "error") || undefined} />
      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Kpi module="finance" icon="assets" label={t("تكلفة الأصول")} value={money(sum((a) => Number(a.cost)))} />
        <Kpi module="finance" icon="dn" label={t("الإهلاك حتى الآن")} value={money(sum(done))} />
        <Kpi module="finance" icon="wallet" label={t("القيمة الدفترية")} value={money(sum(book))} />
      </div>

      {live.length > 0 && ctx.can("finance", "create") && (
        <Card
          className="print:hidden"
          title={t("إهلاك الشهور")}
          subtitle={since ? `${t("في إهلاك لم يُسجل من شهر")} ${since.slice(0, 7)}` : lastDone ? `${t("مسجل حتى شهر")} ${lastDone.slice(0, 7)}` : t("السيستم يحسب إهلاك كل أصل ويعمل قيد واحد لكل شهر")}
        >
          <div className="flex flex-wrap items-end gap-3">
            <form action={runDepreciation} className="flex flex-wrap items-end gap-3">
              <Field label={t("حتى شهر")}><input type="month" name="through" required max={thisMonth} defaultValue={since ? prevMonth(thisMonth) : thisMonth} className={inputCls} /></Field>
              <SubmitButton className={`${btnCls} h-11`}>{t("سجّل الإهلاك")}</SubmitButton>
            </form>
            {lastDone && ctx.can("finance", "edit") && (
              <details>
                <summary className="cursor-pointer list-none px-2 py-3 text-xs font-bold text-rose-700 [&::-webkit-details-marker]:hidden">{t("تراجع عن آخر شهر")}</summary>
                <form action={undoDepreciation}><SubmitButton className={btnDangerCls}>{t("نعم، تراجع عن آخر شهر")}</SubmitButton></form>
              </details>
            )}
          </div>
        </Card>
      )}

      {ctx.can("finance", "create") && (
        <details className="card mb-6 p-5 print:hidden" open={!assets.length}>
          <summary className="cursor-pointer text-[16px] font-semibold text-slate-800">＋ {t("إضافة أصل")}</summary>
          <div className="mt-4"><AssetEditor /></div>
        </details>
      )}

      <ReportTable
        name="fixed-assets"
        columns={[
          { key: "name", label: t("اسم الأصل") }, { key: "type", label: t("نوع الأصل") }, { key: "date", label: t("تاريخ الشراء") }, { key: "cost", label: t("التكلفة"), type: "money" },
          { key: "done", label: t("مجمع الإهلاك"), type: "money" }, { key: "book", label: t("القيمة الدفترية"), type: "money" }, { key: "next", label: t("الإهلاك الشهري"), type: "money" }, { key: "status", label: t("الحالة") },
        ]}
        rows={assets.map((a) => ({
          id: a.id, href: `/finance/assets/${a.id}`,
          cells: { name: a.name, type: accLabel(gl.byId.get(a.account_id), lang), date: date(a.purchase_date), cost: Number(a.cost), done: done(a), book: book(a), next: next(a), status: t(ASSET_STATUS[a.status].label) },
        }))}
        totals={{ name: t("إجمالي الأصول الشغالة"), cost: sum((a) => Number(a.cost)), done: sum(done), book: sum(book), next: sum(next) }}
        empty={t("لا توجد أصول مسجلة. أضف أول أصل من فوق.")}
      />
    </div>
  );
}

function prevMonth(ym: string) {
  const d = new Date(`${ym}-01T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() - 1);
  return d.toISOString().slice(0, 7);
}
