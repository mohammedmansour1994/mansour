"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requirePerm } from "@/lib/auth";
import { parseNum } from "@/lib/num";

const signed = (v: string) => parseNum(v.replace(/[-−()]/g, "")) * (/^\s*[-−(]/.test(v) ? -1 : 1);

/** Match the ticked book lines to a bank statement. Returns an error to show in the form, so the ticks are not lost. */
export async function reconcileBank(input: { account: string; date: string; opening: string; balance: string; lines: string[]; note: string }): Promise<{ error: string }> {
  const ctx = await requirePerm("finance", "edit");
  const supabase = await createClient();
  const { error } = await supabase.rpc("bank_match_save", {
    p_company: ctx.company?.id, p_account: input.account, p_date: input.date, p_opening: signed(input.opening), p_balance: signed(input.balance),
    p_lines: input.lines, p_note: input.note || null,
  });
  if (error) return { error: error.message };
  revalidatePath("/finance", "layout");
  redirect(`/finance/reconcile?account=${input.account}&ok=1`);
}

export async function undoReconcile(fd: FormData) {
  await requirePerm("finance", "edit");
  const supabase = await createClient();
  const { error } = await supabase.rpc("bank_reconcile_undo", { p_id: String(fd.get("id")) });
  revalidatePath("/finance", "layout");
  redirect(`/finance/reconcile?account=${String(fd.get("account"))}&${error ? `error=${encodeURIComponent(error.message)}` : "ok=1"}`);
}
