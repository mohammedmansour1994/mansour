import { getI18n } from "@/lib/i18n";
import { accLabel, todayIso } from "@/lib/gl";
import { finOptions } from "@/lib/fin-options";
import { ASSET_METHODS, type Asset } from "@/lib/assets";
import { AssetForm } from "./AssetForm";

/** The asset form with its lists and words. */
export async function AssetEditor({ asset, locked }: { asset?: Asset; locked?: boolean }) {
  const { t, lang } = await getI18n();
  const o = await finOptions(lang);
  const fixed = o.gl.byCode.get("12")?.id;
  const accounts = o.gl.postable.filter((a) => (a.parent_id === fixed && !a.is_contra && a.type === "asset" && !a.is_cash && !a.subledger) || a.id === asset?.account_id);
  return (
    <AssetForm
      asset={asset} locked={locked} today={todayIso()} vehicles={o.vehicles} costCenters={o.costCenters} cash={o.cash} suppliers={o.parties}
      accounts={accounts.map((a) => ({ value: a.id, label: accLabel(a, lang) }))}
      methods={Object.entries(ASSET_METHODS).map(([value, l]) => ({ value, label: t(l) }))}
      L={{
        name: t("اسم الأصل"), account: t("نوع الأصل"), cost: t("تكلفة الشراء (د.ك)"), date: t("تاريخ الشراء"), life: t("العمر الإنتاجي (سنة)"), salvage: t("قيمته في آخر عمره"),
        method: t("طريقة الإهلاك"), monthly: t("الإهلاك كل شهر"), firstMonth: t("إهلاك أول شهر"), more: t("تفاصيل أكثر"), vehicle: t("السيارة"), costCenter: t("مركز التكلفة"),
        prior: t("إهلاك سابق (د.ك)"), start: t("بداية الإهلاك في السيستم"), priorHint: t("لو الأصل قديم، اكتب الإهلاك اللي اتحسب قبل كده، وأول شهر يبدأ منه السيستم."), notes: t("ملاحظات"),
        pay: t("تسجيل الشراء"), payNone: t("مسجل قبل كده، بدون قيد شراء"), payCash: t("مدفوع من الصندوق أو البنك"), paySupplier: t("آجل على المورد"),
        from: t("من حساب"), supplier: t("المورد"), save: t("حفظ الأصل"), saving: t("جارٍ الحفظ…"),
      }}
    />
  );
}
