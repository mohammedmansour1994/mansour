import { getI18n } from "@/lib/i18n";
import { PARTY_KINDS } from "@/lib/spend";
import type { Company } from "@/lib/auth";
import { Field, inputCls } from "./ui";

export type Party = {
  id: string; company_id: string | null; kind: string; name: string; name_en: string | null; phone: string | null; email: string | null; address: string | null;
  contact_name: string | null; civil_id: string | null; tax_number: string | null; cr_number: string | null; iban: string | null;
  credit_limit: number | null; payment_days: number | null; notes: string | null; is_active: boolean;
};

/** All the details of a customer or supplier, for adding one and for changing it. */
export async function PartyFields({ p, companies }: { p?: Party; companies: Company[] }) {
  const { t, lang } = await getI18n();
  const text = (name: keyof Party, label: string, extra: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <Field label={label}><input name={name} defaultValue={(p?.[name] as string | number | null) ?? ""} {...extra} className={inputCls} /></Field>
  );
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3">
      {text("name", t("الاسم") + " *", { required: true })}
      {text("name_en", t("الاسم بالإنجليزية"), { dir: "ltr" })}
      <Field label={t("النوع")}>
        <select name="kind" defaultValue={p?.kind ?? "customer"} className={inputCls}>
          {Object.entries(PARTY_KINDS).map(([k, v]) => <option key={k} value={k}>{t(v)}</option>)}
        </select>
      </Field>
      {text("phone", t("الهاتف"), { dir: "ltr", type: "tel" })}
      {text("email", t("البريد الإلكتروني"), { dir: "ltr", type: "email" })}
      {text("contact_name", t("الشخص المسؤول"))}
      {text("address", t("العنوان"))}
      {text("civil_id", t("الرقم المدني"), { dir: "ltr", inputMode: "numeric" })}
      {text("tax_number", t("الرقم الضريبي"), { dir: "ltr" })}
      {text("cr_number", t("السجل التجاري"), { dir: "ltr" })}
      {text("iban", t("رقم الآيبان"), { dir: "ltr" })}
      {text("credit_limit", t("حد الائتمان (د.ك)"), { inputMode: "decimal", placeholder: t("بدون حد") })}
      {text("payment_days", t("مدة السداد (يوم)"), { inputMode: "numeric", placeholder: t("مثال: 30") })}
      <Field label={t("الشركة")}>
        <select name="company_id" defaultValue={p?.company_id ?? ""} className={inputCls}>
          <option value="">{t("مشترك بين كل الشركات")}</option>
          {companies.map((c) => <option key={c.id} value={c.id}>{lang === "en" ? c.name_en || c.name : c.name}</option>)}
        </select>
      </Field>
      {text("notes", t("ملاحظات"))}
    </div>
  );
}
