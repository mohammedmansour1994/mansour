"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requirePerm } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { BUCKET, isFile, uploadFile } from "@/lib/storage";
import { LEAVE_TYPES } from "@/lib/hr";

const toNum = (v: FormDataEntryValue | null) => {
  const n = Number(String(v ?? "").replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/,/g, ""));
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 1000) / 1000 : 0;
};
const str = (v: FormDataEntryValue | null, max = 300) => String(v ?? "").trim().slice(0, max) || null;

function back(fd: FormData, id: string) {
  const b = String(fd.get("back") ?? "");
  return b.startsWith(`/employees/${id}/payroll`) ? b : `/employees/${id}/payroll`;
}
function go(url: string, q: string, hash: string): never {
  redirect(`${url}${url.includes("?") ? "&" : "?"}${q}#${hash}`);
}

async function employee(id: string) {
  const supabase = await createClient();
  const { data } = await supabase.from("employees").select("id, company_id").eq("id", id).single();
  return { supabase, emp: data };
}

/** Save one month's salary (adds the month, or updates it if it is already there), with the bank and deduction documents. */
export async function saveSalaryMonth(fd: FormData) {
  const ctx = await requirePerm("hr", "create");
  const id = String(fd.get("employee_id") ?? "");
  const b = back(fd, id);
  const ym = String(fd.get("month") ?? "");
  if (!/^\d{4}-\d{2}$/.test(ym)) go(b, `error=${encodeURIComponent("اختر الشهر")}`, "salary");
  const { supabase, emp } = await employee(id);
  if (!emp || !ctx.companies.some((c) => c.id === emp.company_id)) go(b, `error=${encodeURIComponent("الموظف غير موجود")}`, "salary");
  const month = `${ym}-01`;
  const { data: old } = await supabase.from("salary_months").select("id, bank_doc_path, deduction_doc_path").eq("employee_id", id).eq("month", month).maybeSingle();
  if (old && !ctx.can("hr", "edit")) go(b, `error=${encodeURIComponent("لا تملك صلاحية لهذا الإجراء.")}`, "salary");

  const row: Record<string, unknown> = {
    company_id: emp!.company_id,
    employee_id: id,
    month,
    basic: toNum(fd.get("basic")),
    allowances: toNum(fd.get("allowances")),
    commission: toNum(fd.get("commission")),
    overtime: toNum(fd.get("overtime")),
    deductions: toNum(fd.get("deductions")),
    deduction_reason: str(fd.get("deduction_reason")),
    paid_on: /^\d{4}-\d{2}-\d{2}$/.test(String(fd.get("paid_on") ?? "")) ? String(fd.get("paid_on")) : null,
    notes: str(fd.get("notes"), 500),
  };
  const uploaded: string[] = [];
  const replaced: string[] = [];
  for (const [field, kind] of [["bank_doc", "bank"], ["deduction_doc", "deduction"]] as const) {
    const f = fd.get(field);
    if (!isFile(f)) continue;
    if (f.size > 15 * 1024 * 1024) go(b, `error=${encodeURIComponent("حجم الملف أكبر من 15 ميغابايت")}`, "salary");
    const path = await uploadFile(supabase, emp!.company_id, `employees/${id}/salary/${ym}-${kind}`, f);
    uploaded.push(path);
    row[`${field}_path`] = path;
    row[`${field}_name`] = f.name;
    const prev = old?.[`${field}_path` as "bank_doc_path" | "deduction_doc_path"];
    if (prev) replaced.push(prev);
  }
  const { error } = old
    ? await supabase.from("salary_months").update(row).eq("id", old.id)
    : await supabase.from("salary_months").insert(row);
  if (error) {
    if (uploaded.length) await supabase.storage.from(BUCKET).remove(uploaded);
    go(b, `error=${encodeURIComponent(error.message)}`, "salary");
  }
  if (replaced.length) await supabase.storage.from(BUCKET).remove(replaced);
  revalidatePath(`/employees/${id}/payroll`);
  go(b, "ok=salary", "salary");
}

export async function deleteSalaryMonth(fd: FormData) {
  await requirePerm("hr", "delete");
  const id = String(fd.get("employee_id") ?? "");
  const b = back(fd, id);
  const supabase = await createClient();
  const { data: row } = await supabase.from("salary_months").select("bank_doc_path, deduction_doc_path").eq("id", String(fd.get("id"))).single();
  const { error } = await supabase.from("salary_months").delete().eq("id", String(fd.get("id")));
  if (error) go(b, `error=${encodeURIComponent(error.message)}`, "salary");
  const paths = [row?.bank_doc_path, row?.deduction_doc_path].filter(Boolean) as string[];
  if (paths.length) await supabase.storage.from(BUCKET).remove(paths);
  revalidatePath(`/employees/${id}/payroll`);
  go(b, "ok=deleted", "salary");
}

export async function addLeave(fd: FormData) {
  const ctx = await requirePerm("hr", "create");
  const id = String(fd.get("employee_id") ?? "");
  const b = back(fd, id);
  const s = String(fd.get("start_date") ?? "");
  const e = String(fd.get("end_date") ?? "") || s;
  const type = String(fd.get("leave_type") ?? "annual");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || !/^\d{4}-\d{2}-\d{2}$/.test(e) || e < s) go(b, `error=${encodeURIComponent("التاريخ غير صحيح")}`, "leave");
  if (!(type in LEAVE_TYPES)) go(b, `error=${encodeURIComponent("نوع الإجازة غير صحيح")}`, "leave");
  const { supabase, emp } = await employee(id);
  if (!emp || !ctx.companies.some((c) => c.id === emp.company_id)) go(b, `error=${encodeURIComponent("الموظف غير موجود")}`, "leave");
  const span = Math.round((Date.parse(e) - Date.parse(s)) / 86400000) + 1;
  const days = toNum(fd.get("days")) || span;
  let doc_path: string | null = null;
  let doc_name: string | null = null;
  const f = fd.get("doc");
  if (isFile(f)) {
    doc_path = await uploadFile(supabase, emp!.company_id, `employees/${id}/leave`, f);
    doc_name = f.name;
  }
  const { error } = await supabase.from("leaves").insert({
    company_id: emp!.company_id, employee_id: id, leave_type: type, start_date: s, end_date: e, days, doc_path, doc_name, notes: str(fd.get("notes"), 500),
  });
  if (error) {
    if (doc_path) await supabase.storage.from(BUCKET).remove([doc_path]);
    go(b, `error=${encodeURIComponent(error.message)}`, "leave");
  }
  revalidatePath(`/employees/${id}/payroll`);
  go(b, "ok=leave", "leave");
}

export async function deleteLeave(fd: FormData) {
  await requirePerm("hr", "delete");
  const id = String(fd.get("employee_id") ?? "");
  const b = back(fd, id);
  const supabase = await createClient();
  const { data: row } = await supabase.from("leaves").select("doc_path").eq("id", String(fd.get("id"))).single();
  const { error } = await supabase.from("leaves").delete().eq("id", String(fd.get("id")));
  if (error) go(b, `error=${encodeURIComponent(error.message)}`, "leave");
  if (row?.doc_path) await supabase.storage.from(BUCKET).remove([row.doc_path]);
  revalidatePath(`/employees/${id}/payroll`);
  go(b, "ok=deleted", "leave");
}

/** Leave days the person already had before the system (opening balance). */
export async function setOpeningLeave(fd: FormData) {
  await requirePerm("hr", "edit");
  const id = String(fd.get("employee_id") ?? "");
  const b = back(fd, id);
  const n = Number(String(fd.get("leave_opening_days") ?? "0"));
  const supabase = await createClient();
  const { error } = await supabase.from("employees").update({ leave_opening_days: Number.isFinite(n) ? Math.max(-366, Math.min(366, n)) : 0 }).eq("id", id);
  if (error) go(b, `error=${encodeURIComponent(error.message)}`, "leave");
  revalidatePath(`/employees/${id}/payroll`);
  go(b, "ok=leave", "leave");
}
