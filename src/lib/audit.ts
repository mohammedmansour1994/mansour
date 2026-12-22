import type { T } from "@/lib/i18n";

export type AuditRow = {
  id: number; at: string; user_name: string | null; table_name: string; record_id: string | null; action: string; label: string | null;
  changes: Record<string, [unknown, unknown]> | null;
};

export const AUDIT_TABLES: Record<string, { label: string; href?: string }> = {
  invoices: { label: "فاتورة", href: "/finance/invoices/" },
  invoice_notes: { label: "إشعار خصم / إضافة" },
  vouchers: { label: "سند", href: "/finance/vouchers/" },
  journal_entries: { label: "قيد", href: "/finance/journal/" },
  payment_requests: { label: "طلب صرف", href: "/finance/requests/" },
  parties: { label: "عميل / مورد", href: "/finance/parties/" },
  gl_accounts: { label: "حساب" },
  cost_centers: { label: "مركز تكلفة" },
  bank_reconciliations: { label: "تسوية بنكية" },
  fixed_assets: { label: "أصل ثابت", href: "/finance/assets/" },
  voucher_allocations: { label: "توزيع دفعة على فاتورة" },
  fiscal_periods: { label: "إقفال شهر" },
  fiscal_years: { label: "إقفال سنة" },
};
export const AUDIT_ACTIONS: Record<string, { label: string; tone: "green" | "blue" | "red" }> = {
  INSERT: { label: "إضافة", tone: "green" },
  UPDATE: { label: "تعديل", tone: "blue" },
  DELETE: { label: "حذف", tone: "red" },
};

const FIELDS: Record<string, string> = {
  amount: "المبلغ", subtotal: "المبلغ قبل الخصم والضريبة", discount: "الخصم", tax_rate: "نسبة الضريبة %", tax_amount: "الضريبة", total: "الإجمالي",
  invoice_date: "التاريخ", entry_date: "التاريخ", voucher_date: "التاريخ", note_date: "التاريخ", due_date: "تاريخ الاستحقاق", period: "شهر الفاتورة",
  reference: "المرجع", description: "البيان", status: "الحالة", cancel_reason: "سبب الإلغاء", rejected_reason: "سبب الرفض", reason: "السبب",
  name: "الاسم", name_ar: "الاسم", name_en: "الاسم بالإنجليزية", phone: "الهاتف", email: "البريد الإلكتروني", address: "العنوان", civil_id: "الرقم المدني",
  tax_number: "الرقم الضريبي", cr_number: "السجل التجاري", iban: "رقم الآيبان", contact_name: "الشخص المسؤول", credit_limit: "حد الائتمان",
  payment_days: "مدة السداد (يوم)", notes: "ملاحظات", kind: "النوع", is_active: "مفعّل", is_cash: "بنك أو صندوق", code: "الرمز",
  cost: "التكلفة", salvage: "قيمته في آخر عمره", life_months: "العمر الإنتاجي (شهر)", method: "طريقة الإهلاك", purchase_date: "تاريخ الشراء",
  disposed_on: "تاريخ البيع أو الاستبعاد", disposal_amount: "مبلغ البيع", cost_center_id: "مركز التكلفة", vehicle_id: "السيارة",
  party_id: "الطرف", account_id: "البند", lines: "البنود",
};
const VALUES: Record<string, string> = {
  active: "سارية", cancelled: "ملغاة", issued: "صادر", draft: "مسودة", submitted: "بانتظار الاعتماد", approved: "معتمد", posted: "مُرحَّل", rejected: "مرفوض",
  reversed: "معكوس", disposed: "مباع أو مستبعد", straight: "قسط ثابت (نفس المبلغ كل شهر)", declining: "قسط متناقص (أكبر في البداية)", paid: "مصروف", reviewed: "تمت المراجعة", returned: "أُعيد للتعديل", open: "مفتوحة", closed: "مقفلة", true: "نعم", false: "لا",
  supplier: "مورد", customer: "عميل", platform: "منصة توصيل", landlord: "مؤجر", government: "جهة حكومية", other: "أخرى",
};

/** The changed fields a person cares about, as "field: before ← after". Ids and item lists only say that they changed. */
export function auditChanges(changes: AuditRow["changes"], t: T): { field: string; from?: string; to?: string }[] {
  const show = (v: unknown) => (v == null || v === "" ? "—" : VALUES[String(v)] ? t(VALUES[String(v)]) : typeof v === "number" ? v.toLocaleString("en-US", { maximumFractionDigits: 3 }) : String(v));
  return Object.entries(changes ?? {}).flatMap(([k, [a, b]]) => {
    if (!FIELDS[k]) return [];
    return k.endsWith("_id") && k !== "civil_id" || k === "lines" ? [{ field: t(FIELDS[k]) }] : [{ field: t(FIELDS[k]), from: show(a), to: show(b) }];
  });
}
