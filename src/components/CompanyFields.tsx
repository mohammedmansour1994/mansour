import { inputCls } from "./ui";

export function CompanyFields({ v = {} }: { v?: Record<string, string | null> }) {
  const f = (k: string) => v[k] ?? "";
  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
      <label className="block text-sm"><span className="mb-1 block text-slate-600">اسم الشركة *</span><input name="name" required defaultValue={f("name")} className={inputCls} /></label>
      <label className="block text-sm"><span className="mb-1 block text-slate-600">الاسم بالإنجليزي</span><input name="name_en" defaultValue={f("name_en")} dir="ltr" className={inputCls} /></label>
      <label className="block text-sm"><span className="mb-1 block text-slate-600">رقم السجل التجاري</span><input name="cr_number" defaultValue={f("cr_number")} className={inputCls} /></label>
      <label className="block text-sm"><span className="mb-1 block text-slate-600">ملاحظات</span><input name="notes" defaultValue={f("notes")} className={inputCls} /></label>
    </div>
  );
}
