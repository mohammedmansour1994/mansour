import type { Ctx } from "@/lib/auth";
import { paysDirectly } from "@/lib/spend";

/** Entries made by a voucher, an invoice or another document are corrected on that document (the database enforces it too). */
export const canEditEntry = (ctx: Ctx, e: { status: string; source: string; source_id: string | null; reverses_entry_id: string | null }) =>
  e.status !== "reversed" && !e.reverses_entry_id && !e.source_id && !["payment_voucher", "receipt_voucher", "closing", "payroll", "asset", "note"].includes(e.source) &&
  (ctx.can("finance", "edit") || (["draft", "rejected"].includes(e.status) && ctx.can("finance", "create")));

export const canEditVoucher = (ctx: Ctx, v: { status: string; type: string }) =>
  v.status === "issued" && ctx.has("voucher.cancel") && (v.type === "payment" ? paysDirectly(ctx) : ctx.has("voucher.issue"));
