"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getCtx, requirePerm } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PLATFORMS, type Platform } from "@/lib/ops";
import { BUCKET, isFile, uploadFile } from "@/lib/storage";

type In = {
  id?: string | null;
  employee_id: string;
  company_id: string;
  platform: Platform;
  orders: number;
  hours: number;
  supervisor_id: string | null;
  cash_collected: number;
  notes: string | null;
};

const num = (v: unknown, max: number) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(Math.max(n, 0), max) : 0;
};

/** Save one day of the operations log: new lines are added, changed lines updated, emptied lines removed. */
export async function saveDaily(fd: FormData) {
  const ctx = await getCtx();
  if (!ctx.can("operations", "create") && !ctx.can("operations", "edit")) redirect("/?denied=1");
  const date = String(fd.get("date") ?? "");
  const back = String(fd.get("back") ?? "/operations/daily");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) redirect(`${back}&error=${encodeURIComponent("التاريخ غير صحيح")}`);
  let rows: In[] = [];
  try {
    rows = JSON.parse(String(fd.get("rows") ?? "[]"));
  } catch {
    rows = [];
  }
  const supabase = await createClient();
  let saved = 0;
  const errors: string[] = [];
  for (const r of rows.slice(0, 3000)) {
    const platform = PLATFORMS.includes(r.platform) ? r.platform : "talabat";
    const row = {
      company_id: String(r.company_id),
      employee_id: String(r.employee_id),
      work_date: date,
      platform,
      orders: Math.round(num(r.orders, 1000)),
      hours: num(r.hours, 24),
      supervisor_id: r.supervisor_id || null,
      cash_collected: num(r.cash_collected, 100000),
      notes: r.notes?.toString().slice(0, 500) || null,
    };
    const empty = !row.orders && !row.hours && !row.cash_collected && !row.notes;
    if (r.id) {
      const q = empty
        ? ctx.can("operations", "delete")
          ? supabase.from("driver_daily").delete().eq("id", r.id)
          : supabase.from("driver_daily").update({ ...row }).eq("id", r.id)
        : supabase.from("driver_daily").update(row).eq("id", r.id);
      const { error } = await q;
      if (error) errors.push(error.message);
      else saved++;
    } else if (!empty) {
      const { error } = await supabase.from("driver_daily").upsert(row, { onConflict: "employee_id,work_date,platform" });
      if (error) errors.push(error.message);
      else saved++;
    }
  }
  revalidatePath("/operations/daily");
  revalidatePath("/operations/performance");
  const sep = back.includes("?") ? "&" : "?";
  if (errors.length) redirect(`${back}${sep}error=${encodeURIComponent(errors[0])}`);
  redirect(`${back}${sep}ok=${saved}`);
}

/** Revenue the company earns per order on each platform, and the usual working days in a month. */
export async function saveRates(fd: FormData) {
  const ctx = await requirePerm("operations", "edit");
  const company = String(fd.get("company_id"));
  const back = String(fd.get("back") ?? "/operations/performance");
  if (!ctx.companies.some((c) => c.id === company)) redirect(back);
  const supabase = await createClient();
  const rows = PLATFORMS.map((p) => ({
    company_id: company,
    platform: p,
    revenue_per_order: num(fd.get(`rate_${p}`), 1000),
    working_days: Math.round(num(fd.get("working_days"), 31)) || 26,
  }));
  const { error } = await supabase.from("platform_rates").upsert(rows);
  const sep = back.includes("?") ? "&" : "?";
  if (error) redirect(`${back}${sep}error=${encodeURIComponent(error.message)}`);
  revalidatePath("/operations/performance");
  redirect(`${back}${sep}ok=rates`);
}

/** A driver handed cash to the company: amount, who received it and a photo of the signed receipt. */
export async function addHandover(fd: FormData) {
  const ctx = await requirePerm("operations", "create");
  const back = String(fd.get("back") ?? "/operations/report");
  const sep = back.includes("?") ? "&" : "?";
  const fail = (m: string) => redirect(`${back}${sep}error=${encodeURIComponent(m)}#cash`);
  const employee_id = String(fd.get("employee_id") ?? "");
  const date = String(fd.get("handover_date") ?? "");
  const amount = Number(String(fd.get("amount") ?? "").replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))));
  if (!employee_id) fail("اختر السائق");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) fail("التاريخ غير صحيح");
  if (!Number.isFinite(amount) || amount <= 0) fail("اكتب مبلغًا صحيحًا");
  const supabase = await createClient();
  const { data: emp } = await supabase.from("employees").select("company_id").eq("id", employee_id).single();
  if (!emp || !ctx.companies.some((c) => c.id === emp.company_id)) fail("السائق غير موجود");
  const file = fd.get("receipt");
  let receipt_path: string | null = null;
  let receipt_name: string | null = null;
  if (isFile(file)) {
    if (file.size > 15 * 1024 * 1024) fail("حجم الصورة أكبر من 15 ميغابايت");
    try {
      receipt_path = await uploadFile(supabase, emp!.company_id, `cash/${employee_id}`, file);
      receipt_name = file.name;
    } catch (e) {
      fail((e as Error).message);
    }
  }
  const { error } = await supabase.from("cash_handovers").insert({
    company_id: emp!.company_id,
    employee_id,
    handover_date: date,
    amount: Math.round(amount * 1000) / 1000,
    received_by: String(fd.get("received_by") ?? "").trim().slice(0, 120) || ctx.profile.full_name,
    reference: String(fd.get("reference") ?? "").trim().slice(0, 120) || null,
    notes: String(fd.get("notes") ?? "").trim().slice(0, 500) || null,
    receipt_path,
    receipt_name,
  });
  if (error) {
    if (receipt_path) await supabase.storage.from(BUCKET).remove([receipt_path]);
    fail(error.message);
  }
  revalidatePath("/operations/report");
  redirect(`${back}${sep}ok=cash#cash`);
}

export async function deleteHandover(fd: FormData) {
  await requirePerm("operations", "delete");
  const id = String(fd.get("id") ?? "");
  const back = String(fd.get("back") ?? "/operations/report");
  const supabase = await createClient();
  const { data: row } = await supabase.from("cash_handovers").select("receipt_path").eq("id", id).single();
  const { error } = await supabase.from("cash_handovers").delete().eq("id", id);
  const sep = back.includes("?") ? "&" : "?";
  if (error) redirect(`${back}${sep}error=${encodeURIComponent(error.message)}#cash`);
  if (row?.receipt_path) await supabase.storage.from(BUCKET).remove([row.receipt_path]);
  revalidatePath("/operations/report");
  redirect(`${back}${sep}ok=deleted#cash`);
}
