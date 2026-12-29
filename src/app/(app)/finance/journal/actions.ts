"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requirePerm } from "@/lib/auth";
import { getI18n } from "@/lib/i18n";
import { parseNum } from "@/lib/num";

const s = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim() || null;

/** Save the row of an entry: date, description, reference, and the amount when it has one amount. Everything else is sent back as it is. */
export async function saveEntryRow(fd: FormData): Promise<{ error?: string }> {
  await requirePerm("finance", "create");
  const { t } = await getI18n();
  const supabase = await createClient();
  const id = s(fd, "id");
  const amount = fd.has("amount") ? parseNum(fd.get("amount")) : null;
  const [{ data: e }, { data: v }, { data: lines }] = await Promise.all([
    supabase.from("journal_entries").select("id, description").eq("id", id).maybeSingle(),
    supabase.from("vouchers").select("*").eq("entry_id", id).eq("status", "issued").maybeSingle(),
    supabase.from("journal_lines").select("*").eq("entry_id", id).order("line_no"),
  ]);
  if (!e || !lines?.length || (!v && amount != null && lines.length !== 2)) return { error: t("القيد اتغيّر. حدّث الصفحة وجرّب تاني") };
  const { error } = v
    ? await supabase.rpc("voucher_edit", {
        p_voucher: v.id, p_date: s(fd, "date"), p_amount: amount ?? v.amount, p_method: v.method, p_cash_account: lines.find((l) => l.card_id)?.card_id ?? v.cash_account_id,
        p_counter_account: v.counter_account_id, p_employee: v.employee_id, p_party: v.party_id, p_payee: v.payee_name, p_description: s(fd, "description"),
        p_reference: s(fd, "reference"), p_cost_center: v.cost_center_id, p_reason: null,
      })
    : await supabase.rpc("je_edit", {
        p_entry: id, p_date: s(fd, "date"), p_description: s(fd, "description"), p_reference: s(fd, "reference"), p_reason: null,
        p_lines: lines.map((l) => ({
          id: l.id, a: l.account_id, k: l.card_id, d: amount != null && Number(l.debit) ? amount : Number(l.debit), c: amount != null && Number(l.credit) ? amount : Number(l.credit),
          // a line that only repeats the entry's description follows it
          t: l.description === e.description ? "" : l.description, e: l.employee_id, p: l.party_id, cc: l.cost_center_id,
        })),
      });
  if (error) return { error: t(error.message) };
  revalidatePath("/finance", "layout");
  return {};
}

/**
 * Delete an entry the way its kind allows: what never reached the accounts is erased; a posted entry is undone by an
 * opposite one on the same date, through its voucher, invoice or note when it has one, and stays in the history.
 */
export async function deleteEntryRow(fd: FormData): Promise<{ error?: string }> {
  await requirePerm("finance", "view");
  const { t } = await getI18n();
  const supabase = await createClient();
  const id = s(fd, "id");
  const kind = s(fd, "kind");
  const reason = s(fd, "reason") ?? "حذف";
  const changed = { error: t("القيد اتغيّر. حدّث الصفحة وجرّب تاني") };
  let error: { message: string } | null = null;
  if (kind === "waiting") {
    const { error: back } = await supabase.rpc("je_reject", { p_entry: id, p_reason: reason });
    if (back) return { error: t(back.message) };
  }
  if (kind === "draft" || kind === "waiting") {
    const res = await supabase.from("journal_entries").delete().eq("id", id).in("status", ["draft", "rejected"]).select("id");
    if (!res.error && !res.data.length) return changed;
    error = res.error;
  } else if (kind === "posted") ({ error } = await supabase.rpc("je_reverse", { p_entry: id, p_reason: reason }));
  else if (kind === "voucher") {
    const { data: v } = await supabase.from("vouchers").select("id").eq("entry_id", id).eq("status", "issued").maybeSingle();
    if (!v) return changed;
    ({ error } = await supabase.rpc("voucher_cancel", { p_voucher: v.id, p_reason: reason }));
  } else if (kind === "invoice") {
    const { data: i } = await supabase.from("invoices").select("id").eq("entry_id", id).eq("status", "active").maybeSingle();
    if (!i) return changed;
    ({ error } = await supabase.rpc("invoice_cancel", { p_invoice: i.id, p_reason: reason }));
  } else if (kind === "note") {
    const { data: n } = await supabase.from("invoice_notes").select("id").eq("entry_id", id).eq("status", "active").maybeSingle();
    if (!n) return changed;
    ({ error } = await supabase.rpc("note_cancel", { p_note: n.id, p_reason: reason }));
  } else return changed;
  if (error) return { error: t(error.message) };
  revalidatePath("/finance", "layout");
  return {};
}
