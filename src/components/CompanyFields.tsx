import { inputCls } from "./ui";
import { getT } from "@/lib/i18n";

export async function CompanyFields({ v = {} }: { v?: Record<string, string | null> }) {
  const t = await getT();
  const f = (k: string) => v[k] ?? "";
  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
      <label className="block text-sm"><span className="mb-1 block text-slate-600">{t("اسم الشركة *")}</span><input name="name" required defaultValue={f("name")} className={inputCls} /></label>
      <label className="block text-sm"><span className="mb-1 block text-slate-600">{t("الاسم بالإنجليزي")}</span><input name="name_en" defaultValue={f("name_en")} dir="ltr" className={inputCls} /></label>
      <label className="block text-sm"><span className="mb-1 block text-slate-600">{t("رقم السجل التجاري")}</span><input name="cr_number" defaultValue={f("cr_number")} className={inputCls} /></label>
      <label className="block text-sm"><span className="mb-1 block text-slate-600">{t("ملاحظات")}</span><input name="notes" defaultValue={f("notes")} className={inputCls} /></label>
    </div>
  );
}
