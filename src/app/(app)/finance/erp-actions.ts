"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireCap, requirePerm } from "@/lib/auth";
import { parseNum } from "@/lib/num";

const s = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim() || null;
const go = (path: string, kind: "ok" | "error", msg = "1"): never => redirect(`${path}${path.includes("?") ? "&" : "?"}${kind}=${encodeURIComponent(msg)}`);

/** Move money between a cash box and a bank, or between two banks. */
export async function transferCash(fd: FormData) {
  const ctx = await requireCap("voucher.issue");
  const supabase = await createClient();
  const { error } = await supabase.rpc("cash_transfer", {
    p_company: ctx.company?.id, p_date: s(fd, "date"), p_amount: parseNum(fd.get("amount")), p_from: s(fd, "from"), p_to: s(fd, "to"),
    p_reference: s(fd, "reference"), p_description: s(fd, "description"),
  });
  if (error) go("/finance/treasury", "error", error.message);
  revalidatePath("/finance", "layout");
  go("/finance/treasury", "ok");
}

/** Match the ticked book lines to a bank statement. Returns an error to show in the form, so the ticks are not lost. */
export async function reconcileBank(input: { account: string; date: string; balance: string; lines: string[]; note: string }): Promise<{ error: string }> {
  const ctx = await requirePerm("finance", "edit");
  const supabase = await createClient();
  const minus = /^\s*[-−(]/.test(input.balance);
  const balance = parseNum(input.balance.replace(/[-−()]/g, "")) * (minus ? -1 : 1);
  const { error } = await supabase.rpc("bank_reconcile", {
    p_company: ctx.company?.id, p_account: input.account, p_date: input.date, p_balance: balance, p_lines: input.lines, p_note: input.note || null,
  });
  if (error) return { error: error.message };
  revalidatePath("/finance", "layout");
  return go(`/finance/treasury/reconcile?account=${input.account}`, "ok");
}

export async function undoReconcile(fd: FormData) {
  await requirePerm("finance", "edit");
  const supabase = await createClient();
  const path = `/finance/treasury/reconcile?account=${s(fd, "account")}`;
  const { error } = await supabase.rpc("bank_reconcile_undo", { p_id: s(fd, "id") });
  if (error) go(path, "error", error.message);
  revalidatePath("/finance", "layout");
  go(path, "ok");
}

/** Close a finished year, or open it again (general manager only; the database checks it). */
export async function setYear(fd: FormData) {
  const ctx = await requirePerm("finance", "view");
  const supabase = await createClient();
  const year = Number(fd.get("year"));
  const path = `/finance/periods?year=${year}`;
  const { error } = await supabase.rpc(fd.get("action") === "reopen" ? "year_reopen" : "year_close", { p_company: ctx.company?.id, p_year: year });
  if (error) go(path, "error", error.message);
  revalidatePath("/finance", "layout");
  go(path, "ok");
}

/** Add a branch, department or project, or rename or stop one. */
export async function saveCostCenter(fd: FormData) {
  const ctx = await requirePerm("finance", "edit");
  const supabase = await createClient();
  const id = s(fd, "id");
  const row = { name_ar: s(fd, "name_ar"), name_en: s(fd, "name_en"), is_active: fd.get("is_active") === "1" };
  const path = "/finance/reports/cost-centers";
  const { error } = id
    ? await supabase.from("cost_centers").update(row).eq("id", id)
    : await supabase.from("cost_centers").insert({ ...row, code: s(fd, "code"), company_id: ctx.company?.id });
  if (error) go(path, "error", error.code === "23505" ? "الرمز مستخدم من قبل" : error.message);
  revalidatePath("/finance", "layout");
  go(path, "ok");
}
