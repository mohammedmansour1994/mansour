"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getCtx, requirePerm } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PLATFORMS, type Platform } from "@/lib/ops";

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
