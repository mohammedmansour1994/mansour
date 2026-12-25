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

/** Cancel an entry the way its kind allows: delete a draft, send a waiting entry back, reverse a posted one, or cancel its voucher or invoice. */
export async function cancelEntryRow(fd: FormData): Promise<{ error?: string }> {
  await requirePerm("finance", "view");
  const { t } = await getI18n();
  const supabase = await createClient();
  const id = s(fd, "id");
  const kind = s(fd, "kind");
  const reason = s(fd, "reason") ?? "ألغي من شاشة القيود";
  const changed = { error: t("القيد اتغيّر. حدّث الصفحة وجرّب تاني") };
  let error: { message: string } | null = null;
  if (kind === "draft") {
    const res = await supabase.from("journal_entries").delete().eq("id", id).eq("status", "draft").select("id");
    if (!res.error && !res.data.length) return changed;
    error = res.error;
  } else if (kind === "waiting") ({ error } = await supabase.rpc("je_reject", { p_entry: id, p_reason: reason }));
  else if (kind === "posted") ({ error } = await supabase.rpc("je_reverse", { p_entry: id, p_reason: reason }));
  else if (kind === "voucher") {
    const { data: v } = await supabase.from("vouchers").select("id").eq("entry_id", id).eq("status", "issued").maybeSingle();
    if (!v) return changed;
    ({ error } = await supabase.rpc("voucher_cancel", { p_voucher: v.id, p_reason: reason }));
  } else if (kind === "invoice") {
    const { data: i } = await supabase.from("invoices").select("id").eq("entry_id", id).eq("status", "active").maybeSingle();
    if (!i) return changed;
    ({ error } = await supabase.rpc("invoice_cancel", { p_invoice: i.id, p_reason: reason }));
  } else return changed;
  if (error) return { error: t(error.message) };
  revalidatePath("/finance", "layout");
  return {};
}
