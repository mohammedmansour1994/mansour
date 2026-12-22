"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requirePerm } from "@/lib/auth";
import { parseNum } from "@/lib/num";

const s = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim() || null;
const go = (path: string, error?: { message: string } | null): never => {
  if (!error) revalidatePath("/finance", "layout");
  return redirect(`${path}?${error ? `error=${encodeURIComponent(error.message)}` : "ok=1"}`);
};

/** Add or edit an asset. Returns an error to show in the form, so nothing typed is lost. */
export async function saveAsset(fd: FormData): Promise<{ error: string }> {
  const id = s(fd, "id");
  const ctx = await requirePerm("finance", id ? "edit" : "create");
  const supabase = await createClient();
  const start = s(fd, "start_month");
  const { data, error } = await supabase.rpc("asset_save", {
    p_id: id, p_company: ctx.company?.id, p_name: s(fd, "name"), p_account: s(fd, "account_id"), p_purchase: s(fd, "purchase_date"),
    p_cost: parseNum(fd.get("cost")), p_salvage: parseNum(fd.get("salvage")), p_life: Math.round(parseNum(fd.get("life_years")) * 12), p_method: s(fd, "method"),
    p_prior: parseNum(fd.get("prior")), p_start: start ? `${start.slice(0, 7)}-01` : null, p_vehicle: s(fd, "vehicle_id"), p_cost_center: s(fd, "cost_center_id"),
    p_notes: s(fd, "notes"), p_pay: s(fd, "pay") ?? "none", p_cash_account: s(fd, "cash_account_id"), p_party: s(fd, "party_id"),
  });
  if (error) return { error: error.message };
  return go(`/finance/assets/${data}`);
}

/** Record the depreciation of every month that is due, up to the month chosen. */
export async function runDepreciation(fd: FormData) {
  const ctx = await requirePerm("finance", "create");
  const supabase = await createClient();
  const { error } = await supabase.rpc("depreciation_run", { p_company: ctx.company?.id, p_through: `${s(fd, "through")}-01` });
  go("/finance/assets", error);
}

export async function undoDepreciation() {
  const ctx = await requirePerm("finance", "edit");
  const supabase = await createClient();
  const { error } = await supabase.rpc("depreciation_undo", { p_company: ctx.company?.id });
  go("/finance/assets", error);
}

export async function disposeAsset(fd: FormData) {
  await requirePerm("finance", "edit");
  const supabase = await createClient();
  const { error } = await supabase.rpc("asset_dispose", {
    p_id: s(fd, "id"), p_date: s(fd, "date"), p_amount: parseNum(fd.get("amount")), p_cash_account: s(fd, "cash_account_id"),
  });
  go(`/finance/assets/${s(fd, "id")}`, error);
}

/** Undo a sale, or remove an asset added by mistake. */
export async function undoAsset(fd: FormData) {
  await requirePerm("finance", "edit");
  const supabase = await createClient();
  const { error } = await supabase.rpc("asset_undo", { p_id: s(fd, "id") });
  go(`/finance/assets/${s(fd, "id")}`, error);
}
