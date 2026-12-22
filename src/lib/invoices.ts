import type { ScanLabels } from "@/components/ScanUpload";
import type { T } from "@/lib/i18n";

export const DIRECTIONS: Record<string, string> = { purchase: "فاتورة علينا", sales: "فاتورة لنا" };

export type InvoiceLine = { d: string; q: number; p: number };

export const scanLabels = (t: T): ScanLabels => ({
  title: t("صوّر الفاتورة أو اختر ملفها"),
  hint: t("صورة أو PDF، ويمكن إضافة أكثر من صفحة"),
  busy: t("جارٍ الرفع…"),
  tooBig: t("الملف أكبر من 15 ميغابايت"),
  failed: t("لم يكتمل الرفع. احذف الملف وأضفه مرة أخرى"),
  remove: t("حذف"),
});

/** Paid so far and what is left, from the invoice's live vouchers. */
export function settlement(amount: number | string, vouchers: { amount: number | string }[]) {
  const paid = Math.round(vouchers.reduce((a, v) => a + Number(v.amount), 0) * 1000) / 1000;
  return { paid, left: Math.round((Number(amount) - paid) * 1000) / 1000 };
}
