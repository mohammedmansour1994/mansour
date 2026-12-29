import type { Ctx } from "@/lib/auth";
import { paysDirectly } from "@/lib/spend";

/** Entries made by a voucher, an invoice or another document are corrected on that document (the database enforces it too). */
export const canEditEntry = (ctx: Ctx, e: { status: string; source: string; source_id: string | null; reverses_entry_id: string | null }) =>
  e.status !== "reversed" && !e.reverses_entry_id && !e.source_id && !["payment_voucher", "receipt_voucher", "closing", "payroll", "asset", "note"].includes(e.source) &&
  (ctx.can("finance", "edit") || (["draft", "rejected"].includes(e.status) && ctx.can("finance", "create")));

export const canEditVoucher = (ctx: Ctx, v: { status: string; type: string }) =>
  v.status === "issued" && ctx.has("voucher.cancel") && (v.type === "payment" ? paysDirectly(ctx) : ctx.has("voucher.issue"));

/** What cancelling an entry means, or null when it cannot be cancelled here (a cancelled entry, or one that reverses another). */
export type CancelKind = "draft" | "waiting" | "posted" | "voucher" | "invoice";
export function canCancelEntry(
  ctx: Ctx,
  e: { status: string; source: string; source_id: string | null; reverses_entry_id: string | null },
  voucher?: { status: string } | null,
  invoice?: { status: string } | null,
): CancelKind | null {
  if (e.status === "reversed" || e.reverses_entry_id) return null;
  if (voucher) return voucher.status === "issued" && ctx.has("voucher.cancel") ? "voucher" : null;
  if (invoice) return invoice.status === "active" && (ctx.has("voucher.cancel") || (e.status !== "posted" && ctx.can("finance", "edit"))) ? "invoice" : null;
  if (["closing", "payroll", "asset", "note"].includes(e.source)) return null;
  if (e.status === "draft") return !e.source_id && ctx.can("finance", "create") ? "draft" : null;
  if (!ctx.can("finance", "edit")) return null;
  return e.status === "posted" ? "posted" : ["submitted", "approved"].includes(e.status) ? "waiting" : null;
}

/** Where an entry shown in a statement is corrected: its voucher, or the entry itself. Null when it cannot be. */
export const editEntryHref = (ctx: Ctx, e: { id: string; status: string; source: string; source_id: string | null; reverses_entry_id: string | null }) =>
  e.source_id && (e.source === "payment_voucher" || e.source === "receipt_voucher")
    ? canEditVoucher(ctx, { status: e.status === "posted" ? "issued" : "", type: e.source === "payment_voucher" ? "payment" : "receipt" }) ? `/finance/vouchers/${e.source_id}/edit` : null
    : canEditEntry(ctx, e) ? `/finance/journal/${e.id}/edit` : null;
