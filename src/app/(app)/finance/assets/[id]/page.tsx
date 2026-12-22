import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { requirePerm } from "@/lib/auth";
import { getI18n } from "@/lib/i18n";
import { STATUS_BADGES, accLabel, loadGl, sp1, todayIso } from "@/lib/gl";
import { round3 } from "@/lib/invoices";
import { ASSET_METHODS, ASSET_STATUS, type Asset, type AssetState } from "@/lib/assets";
import { Badge, ButtonLink, Card, Dl, Field, Flash, Kpi, PageHeader, btnDangerCls, inputCls } from "@/components/ui";
import { AssetEditor } from "@/components/AssetEditor";
import { RecordElsewhere } from "@/components/RecordElsewhere";
import { RecordHistory } from "@/components/RecordHistory";
import { ReportTable } from "@/components/ReportTable";
import { SubmitButton } from "@/components/SubmitButton";
import { disposeAsset, undoAsset } from "../actions";

/** One asset: its value now, the depreciation recorded and still to come, and its sale. */
export default async function AssetPage({ params, searchParams }: PageProps<"/finance/assets/[id]">) {
  const ctx = await requirePerm("finance", "view");
  const { id } = await params;
  const sp = await searchParams;
  const { t, lang, money, date } = await getI18n();
  const supabase = await createClient();
  const { data } = await supabase.from("fixed_assets").select("*, vehicles(plate_no), cost_centers(name_ar, name_en)").eq("id", id).maybeSingle();
  if (!data) return <RecordElsewhere table="fixed_assets" id={id} back={`/finance/assets/${id}`} />;
  const a = data as Asset & { vehicles: { plate_no: string } | null; cost_centers: { name_ar: string; name_en: string | null } | null };
  const [gl, { data: st }, { data: posted }, { data: plan }, { data: entries }] = await Promise.all([
    loadGl(supabase),
    supabase.rpc("asset_list", { p_company: ctx.company?.id }).eq("id", id).maybeSingle(),
    supabase.from("asset_depreciation").select("month, amount, entry_id, journal_entries(entry_no, status)").eq("asset_id", id).order("month"),
    supabase.rpc("asset_plan", { p_asset: id }),
    supabase.from("journal_entries").select("id, entry_no, status").in("id", [a.entry_id, a.disposal_entry_id].filter((x): x is string => !!x)),
  ]);
  const state = st as AssetState | null;
  const rows = (posted ?? []) as unknown as { month: string; amount: number; entry_id: string; journal_entries: { entry_no: number; status: string } }[];
  const canEdit = ctx.can("finance", "edit");
  const active = a.status === "active";
  const recorded = rows.map((r, i) => ({ ...r, book: round3(rows.slice(0, i + 1).reduce((left, x) => left - Number(x.amount), Number(a.cost) - Number(a.prior))) }));
  const entry = (eid: string | null) => {
    const e = entries?.find((x) => x.id === eid);
    return e && <Link href={`/finance/journal/${e.id}`} className="inline-flex items-center gap-2 text-brand hover:underline">#{e.entry_no} <Badge tone={STATUS_BADGES[e.status]?.tone}>{t(STATUS_BADGES[e.status]?.label ?? e.status)}</Badge></Link>;
  };

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader
        module="finance" icon="assets" title={a.name} subtitle={`${a.serial} · ${accLabel(gl.byId.get(a.account_id), lang)}`}
        actions={<ButtonLink href="/finance/assets" variant="secondary" icon="assets">{t("كل الأصول")}</ButtonLink>}
      />
      <Flash ok={sp.ok ? t("تم بنجاح") : undefined} error={sp1(sp, "error") || undefined} />
      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Kpi module="finance" icon="assets" label={t("التكلفة")} value={money(a.cost)} />
        <Kpi module="finance" icon="dn" label={t("الإهلاك حتى الآن")} value={money(state?.done ?? 0)} />
        <Kpi module="finance" icon="wallet" label={t("القيمة الدفترية")} value={active ? money(state?.book_value ?? 0) : "—"} />
      </div>
      <Card title={t("بيانات الأصل")} actions={<Badge tone={ASSET_STATUS[a.status].tone}>{t(ASSET_STATUS[a.status].label)}</Badge>}>
        <Dl
          rows={[
            [t("تاريخ الشراء"), date(a.purchase_date)],
            [t("العمر الإنتاجي"), `${a.life_months} ${t("شهر")}`],
            [t("طريقة الإهلاك"), t(ASSET_METHODS[a.method])],
            [t("قيمته في آخر عمره"), money(a.salvage)],
            ...(Number(a.prior) ? [[t("إهلاك سابق (د.ك)"), money(a.prior)] as [string, string]] : []),
            ...(a.vehicles ? [[t("السيارة"), <bdi key="v">{a.vehicles.plate_no}</bdi>] as [string, React.ReactNode]] : []),
            ...(a.cost_centers ? [[t("مركز التكلفة"), lang === "en" ? a.cost_centers.name_en || a.cost_centers.name_ar : a.cost_centers.name_ar] as [string, string]] : []),
            ...(a.entry_id ? [[t("قيد الشراء"), entry(a.entry_id)] as [string, React.ReactNode]] : []),
            ...(a.disposed_on ? [[t("تاريخ البيع أو الاستبعاد"), date(a.disposed_on)], [t("مبلغ البيع"), money(a.disposal_amount ?? 0)], [t("قيد البيع"), entry(a.disposal_entry_id)]] as [string, React.ReactNode][] : []),
            ...(a.notes ? [[t("ملاحظات"), a.notes] as [string, string]] : []),
          ]}
        />
      </Card>

      {active && canEdit && (
        <div className="print:hidden">
          <details className="card mb-6 p-5">
            <summary className="cursor-pointer text-sm font-semibold text-slate-800">{t("تعديل الأصل")}</summary>
            <div className="mt-4"><AssetEditor asset={a} locked={!!a.entry_id || rows.length > 0} /></div>
          </details>
          <details className="card mb-6 p-5">
            <summary className="cursor-pointer text-sm font-semibold text-slate-800">{t("بيع الأصل أو استبعاده")}</summary>
            <p className="mt-3 text-sm text-slate-500">{t("السيستم يحسب الربح أو الخسارة ويعمل القيد لوحده. لو الأصل اتلف أو خرج من غير بيع، اكتب المبلغ صفر.")}</p>
            <form action={disposeAsset} className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-4 md:items-end">
              <input type="hidden" name="id" value={a.id} />
              <Field label={t("التاريخ") + " *"}><input type="date" name="date" required max={todayIso()} defaultValue={todayIso()} className={inputCls} /></Field>
              <Field label={t("مبلغ البيع") + " *"}><input name="amount" required inputMode="decimal" placeholder="0.000" className={`${inputCls} num font-semibold`} /></Field>
              <Field label={t("إلى حساب")}>
                <select name="cash_account_id" className={inputCls}>{gl.postable.filter((x) => x.is_cash).map((x) => <option key={x.id} value={x.id}>{accLabel(x, lang)}</option>)}</select>
              </Field>
              <SubmitButton className={`${btnDangerCls} h-11 justify-center`}>{t("تأكيد البيع أو الاستبعاد")}</SubmitButton>
            </form>
          </details>
        </div>
      )}
      {canEdit && (a.status === "disposed" || (active && !rows.length)) && (
        <details className="card mb-6 p-5 print:hidden">
          <summary className="cursor-pointer text-sm font-semibold text-rose-700">{active ? t("إلغاء الأصل (أُضيف بالخطأ)") : t("التراجع عن البيع")}</summary>
          <form action={undoAsset} className="mt-3">
            <input type="hidden" name="id" value={a.id} />
            <SubmitButton className={btnDangerCls}>{active ? t("نعم، ألغِ الأصل") : t("نعم، تراجع عن البيع")}</SubmitButton>
          </form>
        </details>
      )}

      <h2 className="mb-1 text-lg font-bold text-slate-900">{t("جدول الإهلاك")}</h2>
      <ReportTable
        name={a.serial}
        columns={[{ key: "month", label: t("الشهر"), type: "ltr" }, { key: "amount", label: t("الإهلاك"), type: "money" }, { key: "book", label: t("القيمة بعده"), type: "money" }, { key: "state", label: t("الحالة") }]}
        rows={[
          ...recorded.map((r) => ({ id: r.month, href: `/finance/journal/${r.entry_id}`, cells: { month: r.month.slice(0, 7), amount: Number(r.amount), book: r.book, state: t(STATUS_BADGES[r.journal_entries.status]?.label ?? "") } })),
          ...((plan ?? []) as { month: string; amount: number; book_value: number }[]).map((r) => ({ id: r.month, cells: { month: r.month.slice(0, 7), amount: Number(r.amount), book: Number(r.book_value), state: t("قادم") } })),
        ]}
        empty={t("لا يوجد إهلاك لهذا الأصل.")}
      />
      <RecordHistory id={id} />
    </div>
  );
}
