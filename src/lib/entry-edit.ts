import type { Ctx } from "@/lib/auth";
import { paysDirectly } from "@/lib/spend";
import type { T } from "@/lib/i18n";

/** Entries made by a voucher, an invoice or another document are corrected on that document (the database enforces it too). */
export const canEditEntry = (ctx: Ctx, e: { status: string; source: string; source_id: string | null; reverses_entry_id: string | null }) =>
  e.status !== "reversed" && !e.reverses_entry_id && !e.source_id && !["payment_voucher", "receipt_voucher", "closing", "payroll", "asset", "note"].includes(e.source) &&
  (ctx.can("finance", "edit") || (["draft", "rejected"].includes(e.status) && ctx.can("finance", "create")));

export const canEditVoucher = (ctx: Ctx, v: { status: string; type: string }) =>
  v.status === "issued" && ctx.has("voucher.cancel") && (v.type === "payment" ? paysDirectly(ctx) : ctx.has("voucher.issue"));

/** What deleting an entry means, or null when it cannot be deleted here (a deleted entry, or one that reverses another). */
export type DeleteKind = "draft" | "waiting" | "posted" | "voucher" | "invoice" | "note";
export function canDeleteEntry(
  ctx: Ctx,
  e: { status: string; source: string; source_id: string | null; reverses_entry_id: string | null },
  voucher?: { status: string } | null,
  invoice?: { status: string } | null,
): DeleteKind | null {
  if (e.status === "reversed" || e.reverses_entry_id) return null;
  if (voucher) return voucher.status === "issued" && ctx.has("voucher.cancel") ? "voucher" : null;
  if (invoice) return invoice.status === "active" && (ctx.has("voucher.cancel") || (e.status !== "posted" && ctx.can("finance", "edit"))) ? "invoice" : null;
  if (e.source === "note") return ctx.has("voucher.cancel") || (e.status !== "posted" && ctx.can("finance", "edit")) ? "note" : null;
  if (["closing", "payroll", "asset"].includes(e.source)) return null;
  if (e.status === "draft") return !e.source_id && ctx.can("finance", "create") ? "draft" : null;
  if (!ctx.can("finance", "edit")) return null;
  return e.status === "posted" ? "posted" : ["submitted", "approved"].includes(e.status) && !e.source_id ? "waiting" : null;
}

/** Where an entry shown in a statement is corrected: its voucher, or the entry itself. Null when it cannot be. */
export const editEntryHref = (ctx: Ctx, e: { id: string; status: string; source: string; source_id: string | null; reverses_entry_id: string | null }) =>
  e.source_id && (e.source === "payment_voucher" || e.source === "receipt_voucher")
    ? canEditVoucher(ctx, { status: e.status === "posted" ? "issued" : "", type: e.source === "payment_voucher" ? "payment" : "receipt" }) ? `/finance/vouchers/${e.source_id}/edit` : null
    : canEditEntry(ctx, e) ? `/finance/journal/${e.id}/edit` : null;

/** Where an entry shown in a statement is deleted: its page, with the question open. */
export const deleteEntryHref = (ctx: Ctx, e: Parameters<typeof editEntryHref>[1]) =>
  canDeleteEntry(ctx, e, e.source_id && ["payment_voucher", "receipt_voucher"].includes(e.source) ? { status: "issued" } : null, e.source_id && ["ar", "ap"].includes(e.source) ? { status: "active" } : null)
    ? `/finance/journal/${e.id}?del=1` : null;

/**
 * The ids of deleted entries together with the entries that undid them, when both carry the same date: they add up to
 * nothing, so the lists and statements leave them out. An undoing entry that was itself undone stays in view.
 */
export function deletedPairs(entries: { id: string; status: string; entry_date: string; reverses_entry_id: string | null }[]) {
  const byId = new Map(entries.map((e) => [e.id, e]));
  const out = new Set<string>();
  for (const e of entries) {
    const o = e.status === "posted" && e.reverses_entry_id ? byId.get(e.reverses_entry_id) : undefined;
    if (o && o.entry_date === e.entry_date) { out.add(e.id); out.add(o.id); }
  }
  return out;
}

export const deleteLabels = (t: T): Record<"reason" | "confirm" | "close" | "saving" | DeleteKind, string> => ({
  reason: t("السبب (اختياري)"), confirm: t("تأكيد الحذف"), close: t("رجوع"), saving: t("جارٍ الحفظ…"),
  draft: t("المسودة هتتمسح نهائياً."), waiting: t("القيد لسه ما نزلش في الحسابات، فهيتمسح نهائياً."),
  posted: t("القيد هيتشال من الحسابات والكشوف، ويفضل محفوظ في السجل باسم اللي حذفه. لو شهره مقفول أو متطابق مع البنك، بينزل عكسه بتاريخ النهارده."),
  voucher: t("السند وقيده هيتشالوا من الحسابات والكشوف، ويفضلوا محفوظين في السجل باسم اللي حذفهم."),
  invoice: t("الفاتورة هتتلغي وقيدها هيتشال من الحسابات، ويفضلوا محفوظين في السجل."),
  note: t("الإشعار هيتلغي وقيده هيتشال من الحسابات، ويفضلوا محفوظين في السجل."),
});
