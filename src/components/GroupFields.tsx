import { inputCls } from "./ui";
import { getT } from "@/lib/i18n";

type Opt = { value: string; label: string };

export async function GroupFields({
  values = {},
  companies,
  supervisors,
}: {
  values?: Record<string, string | null>;
  companies: Opt[];
  supervisors: Opt[];
}) {
  const t = await getT();
  const v = (k: string) => values[k] ?? "";
  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
      <label className="block text-sm">
        <span className="mb-1 block text-slate-600">{t("اسم المجموعة *")}</span>
        <input name="name" required defaultValue={v("name")} className={inputCls} />
      </label>
      <label className="block text-sm">
        <span className="mb-1 block text-slate-600">{t("الشركة *")}</span>
        <select name="company_id" required defaultValue={v("company_id") || companies[0]?.value} className={inputCls}>
          {companies.map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
      </label>
      <label className="block text-sm">
        <span className="mb-1 block text-slate-600">{t("المشرف المسؤول")}</span>
        <select name="supervisor_id" defaultValue={v("supervisor_id")} className={inputCls}>
          <option value="">—</option>
          {supervisors.map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
      </label>
      <label className="block text-sm">
        <span className="mb-1 block text-slate-600">{t("المنطقة")}</span>
        <input name="area" defaultValue={v("area")} className={inputCls} />
      </label>
      <label className="block text-sm">
        <span className="mb-1 block text-slate-600">{t("المنصة")}</span>
        <select name="platform" defaultValue={v("platform")} className={inputCls}>
          <option value="">—</option>
          <option value="طلبات">{t("طلبات")}</option>
          <option value="كيتا">{t("كيتا")}</option>
          <option value="طلبات وكيتا">{t("طلبات وكيتا")}</option>
          <option value="أخرى">{t("أخرى")}</option>
        </select>
      </label>
      <label className="block text-sm">
        <span className="mb-1 block text-slate-600">{t("ملاحظات")}</span>
        <input name="notes" defaultValue={v("notes")} className={inputCls} />
      </label>
    </div>
  );
}
