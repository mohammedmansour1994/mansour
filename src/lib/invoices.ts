import type { SupabaseClient } from "@supabase/supabase-js";
import type { ScanLabels } from "@/components/ScanUpload";
import type { T } from "@/lib/i18n";

export const DIRECTIONS: Record<string, string> = { purchase: "فاتورة علينا", sales: "فاتورة لنا" };
/** Notes on a customer's or supplier's account: one lowers what is owed, the other raises it. */
export const NOTE_KINDS: Record<string, string> = { reduce: "إشعار خصم", add: "إشعار إضافة" };

export type InvoiceLine = { d: string; q: number; p: number };
/** An agreed item and its price; no quantity means it is typed on every invoice. */
export type ContractItem = { d: string; q: number | null; p: number };

export const scanLabels = (t: T): ScanLabels => ({
  title: t("صوّر الفاتورة أو اختر ملفها"),
  hint: t("صورة أو PDF، ويمكن إضافة أكثر من صفحة"),
  busy: t("جارٍ الرفع…"),
  tooBig: t("الملف أكبر من 15 ميغابايت"),
  failed: t("لم يكتمل الرفع. احذف الملف وأضفه مرة أخرى"),
  remove: t("حذف"),
});

/** The same picker on the pay / collect form: it holds the proof of the transfer. */
export const proofLabels = (t: T): ScanLabels => ({
  ...scanLabels(t),
  title: t("صورة التحويل أو الإيصال"),
  hint: t("صورة أو PDF، تتحفظ مع السند"),
});

export const round3 = (n: number) => Math.round(n * 1000) / 1000;

export type NoteRow = { kind: string; amount: number | string; status: string; journal_entries: { status: string } | null };

/** Paid so far and what is left, from the invoice's live vouchers and the notes that are in the books. */
export function settlement(amount: number | string, vouchers: { amount: number | string; status: string }[], notes: NoteRow[] = []) {
  const paid = round3(vouchers.filter((v) => v.status === "issued").reduce((a, v) => a + Number(v.amount), 0));
  const adjust = round3(
    notes.filter((n) => n.status === "active" && n.journal_entries?.status === "posted").reduce((a, n) => a + (n.kind === "add" ? 1 : -1) * Number(n.amount), 0),
  );
  return { paid, adjust, left: round3(Number(amount) + adjust - paid) };
}

/** Part of an advance payment used on an invoice, with the voucher it came from. */
export type Allocation = { amount: number | string; vouchers: { status: string } | null };
export type Credit = { voucher_id: string; voucher_no: string; type: string; voucher_date: string; description: string; amount: number; left_amount: number };

/** Payments made for the invoice itself, together with the advances used on it. */
export const payments = (vouchers: { amount: number | string; status: string }[] | null, used: Allocation[] | null) => [
  ...(vouchers ?? []),
  ...(used ?? []).map((a) => ({ amount: a.amount, status: a.vouchers?.status ?? "cancelled" })),
];

export type OpenInvoice = {
  id: string; serial: string; reference: string | null; description: string | null; party_id: string;
  invoice_date: string; due_date: string | null; amount: number; left_amount: number;
};
export type Aging = {
  party_id: string; not_due: number; d30: number; d60: number; d90: number; older: number;
  open_total: number; open_count: number; late_count: number; late_total: number; ledger: number;
};

/** What each customer (sales) or supplier (purchase) owes or is owed, by age. */
export async function partyAging(supabase: SupabaseClient, company: string | undefined, direction: "sales" | "purchase", asof: string) {
  const out: Aging[] = [];
  for (let at = 0; ; at += 1000) {
    const { data, error } = await supabase
      .rpc("party_aging", { p_company: company, p_direction: direction, p_asof: asof })
      .order("party_id")
      .range(at, at + 999);
    if (error) throw new Error(error.message);
    out.push(...((data ?? []) as Aging[]));
    if ((data ?? []).length < 1000) break;
  }
  return out;
}
export const sumOf = <K extends string>(rows: Record<K, number | string>[], k: K) => round3(rows.reduce((s, r) => s + Number(r[k]), 0));
